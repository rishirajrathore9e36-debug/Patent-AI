"""
RAG service: retrieves relevant prior-art patents from FAISS and generates
citation-grounded answers using the Gemini API (with extractive fallback).
"""

import logging
import os
from typing import Optional

from app.config import get_settings
from app.models import PatentResult, RagCitation

logger = logging.getLogger(__name__)

_SYSTEM_INSTRUCTION = (
    "You are PatentAI, an expert patent prior-art analyst. "
    "Answer the user's question strictly based on the retrieved prior-art patents provided in the context. "
    "Always cite specific patent IDs in brackets (for example, [US-10123456-B2]) when referencing prior art. "
    "Highlight technical overlap, key differences, and potential novelty gaps clearly and concisely. "
    "If the retrieved patents do not cover part of the question, state that explicitly rather than inventing details."
)


def _get_api_key() -> str:
    settings = get_settings()
    return (settings.GEMINI_API_KEY or os.getenv("GEMINI_API_KEY", "")).strip()


def is_rag_configured() -> bool:
    """Return True if a Gemini API key is configured for RAG generation."""
    return bool(_get_api_key())


def _build_context_block(results: list[PatentResult]) -> str:
    """Format retrieved FAISS patent records into a grounded prompt context."""
    sections: list[str] = []
    for idx, patent in enumerate(results, start=1):
        desc_excerpt = (patent.description or "")[:900].strip()
        sections.append(
            f"[{idx}] Patent ID: {patent.id}\n"
            f"Title: {patent.title}\n"
            f"Assignee: {patent.assignee or 'N/A'} | Date: {patent.publication_date or 'N/A'} | IPC: {patent.ipc_class or 'N/A'}\n"
            f"Similarity Score: {patent.similarity_score:.3f}\n"
            f"Abstract: {patent.abstract}\n"
            f"Description Excerpt: {desc_excerpt}"
        )
    return "\n\n---\n\n".join(sections)


def _build_citations(results: list[PatentResult]) -> list[RagCitation]:
    return [
        RagCitation(
            patent_id=p.id,
            title=p.title,
            similarity_score=p.similarity_score,
            snippet=p.snippet or p.abstract[:220],
            assignee=p.assignee,
            publication_date=p.publication_date,
        )
        for p in results
    ]


def _build_fallback_answer(
    question: str,
    results: list[PatentResult],
    reason: str,
) -> str:
    """Generate a deterministic, citation-grounded summary when Gemini is unavailable."""
    if not results:
        return "No matching prior-art patents were found in the FAISS index for your query."

    lines = [
        f"({reason} — showing grounded synthesis from the top {len(results)} retrieved patents for: \"{question}\")",
        "",
    ]
    for p in results:
        pct = round(p.similarity_score * 100, 1)
        summary_line = (p.snippet or p.abstract).strip()
        if len(summary_line) > 240:
            summary_line = summary_line[:237].rstrip() + "..."
        lines.append(f"- [{p.id}] {p.title} ({pct}% match): {summary_line}")
    return "\n".join(lines)


def generate_rag_answer(
    question: str,
    results: list[PatentResult],
    context_text: Optional[str] = None,
) -> tuple[str, list[RagCitation], str, bool]:
    """
    Generate a grounded RAG answer from retrieved PatentResult items.

    Returns:
        (answer, citations, model_used, used_fallback)
    """
    settings = get_settings()
    citations = _build_citations(results)

    if not results:
        return (
            "No prior-art patents matched your query in the FAISS index.",
            citations,
            settings.RAG_MODEL,
            True,
        )

    api_key = _get_api_key()
    if not api_key:
        logger.info("[RAG] GEMINI_API_KEY not set — returning extractive citation fallback.")
        fallback = _build_fallback_answer(
            question,
            results,
            reason="GEMINI_API_KEY not configured",
        )
        return fallback, citations, "extractive-fallback", True

    retrieved_context = _build_context_block(results)
    invention_section = (
        f"User Invention / Reference Text:\n{context_text[:6000]}\n\n"
        if context_text
        else ""
    )
    prompt = (
        f"{invention_section}"
        f"Retrieved Prior-Art Patents:\n{retrieved_context}\n\n"
        f"Question: {question}"
    )

    try:
        from google import genai

        client = genai.Client(api_key=api_key)
        interaction = client.interactions.create(
            model=settings.RAG_MODEL,
            system_instruction=_SYSTEM_INSTRUCTION,
            input=prompt,
            store=False,
        )
        answer = (interaction.output_text or "").strip()
        if not answer:
            raise ValueError("Gemini returned an empty response.")
        return answer, citations, settings.RAG_MODEL, False
    except Exception as exc:
        logger.warning("[RAG] Gemini call failed (%s) — using extractive fallback.", exc)
        fallback = _build_fallback_answer(
            question,
            results,
            reason="Gemini API unavailable",
        )
        return fallback, citations, "extractive-fallback", True
