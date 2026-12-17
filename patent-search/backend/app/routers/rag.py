"""
RAG router: prior-art question answering and novelty analysis grounded in FAISS.
"""

import logging
import time
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status

from app.dependencies import get_optional_user
from app.models import RagRequest, RagResponse
from app.services import embedding_service, pdf_service, rag_service, search_service
from app.utils import clean_text

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/rag", tags=["RAG"])


@router.post("/", response_model=RagResponse, summary="Ask Prior-Art AI (RAG)")
async def rag_query(
    body: RagRequest,
    user: Annotated[dict | None, Depends(get_optional_user)] = None,
) -> RagResponse:
    """
    Retrieve top-K similar patents from FAISS and generate a grounded answer
    with patent ID citations using Gemini.
    """
    start_ms = time.perf_counter() * 1000

    retrieval_input = (
        f"{body.question}\n{body.context_text[:2000]}"
        if body.context_text
        else body.question
    )
    cleaned_retrieval = clean_text(retrieval_input)
    if len(cleaned_retrieval) < 5:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Question is too short after cleaning.",
        )

    embedding = embedding_service.get_embedding(cleaned_retrieval)
    results = search_service.search(embedding, body.top_k, cleaned_retrieval)
    logger.info("[RAG] Retrieved %d patents for question (%d chars)", len(results), len(body.question))

    answer, citations, model_used, used_fallback = rag_service.generate_rag_answer(
        question=body.question,
        results=results,
        context_text=body.context_text,
    )

    elapsed_ms = (time.perf_counter() * 1000) - start_ms
    return RagResponse(
        answer=answer,
        citations=citations,
        model_used=model_used,
        retrieved_count=len(results),
        processing_time_ms=round(elapsed_ms, 2),
        used_fallback=used_fallback,
    )


@router.post("/pdf", response_model=RagResponse, summary="Ask Prior-Art AI with PDF")
async def rag_query_pdf(
    file: UploadFile = File(..., description="Invention or patent PDF to analyze"),
    question: str = Form(
        default="Analyze prior-art overlap, key differences, and novelty risks for this document.",
        min_length=5,
        max_length=5_000,
    ),
    top_k: int = Form(default=5, ge=1, le=20),
    user: Annotated[dict | None, Depends(get_optional_user)] = None,
) -> RagResponse:
    """
    Extract text from an uploaded PDF, retrieve matching prior-art patents from FAISS,
    and generate a citation-grounded comparison.
    """
    start_ms = time.perf_counter() * 1000

    file_bytes = await file.read()
    extracted_text = pdf_service.extract_text_from_pdf(file_bytes, file.filename or "")
    cleaned_pdf = clean_text(extracted_text)

    retrieval_input = clean_text(f"{question}\n{cleaned_pdf[:2000]}")
    embedding = embedding_service.get_embedding(retrieval_input)
    results = search_service.search(embedding, top_k, retrieval_input)
    logger.info("[RAG-PDF] Retrieved %d patents for '%s'", len(results), file.filename or "unknown")

    answer, citations, model_used, used_fallback = rag_service.generate_rag_answer(
        question=question.strip(),
        results=results,
        context_text=cleaned_pdf,
    )

    elapsed_ms = (time.perf_counter() * 1000) - start_ms
    return RagResponse(
        answer=answer,
        citations=citations,
        model_used=model_used,
        retrieved_count=len(results),
        processing_time_ms=round(elapsed_ms, 2),
        used_fallback=used_fallback,
    )
