import React, { useState } from 'react';
import { MessageSquareCode, Send, BookOpen, Sparkles, AlertCircle, FileText } from 'lucide-react';
import { useRagQuery, useRagPdf } from '../hooks/useRag';
import { RagResponse } from '../types/patent';
import { ApiError } from '../api/api';

const QUICK_QUESTIONS = [
  'Which existing patents overlap most closely with this technology?',
  'What are the key technical differences and potential novelty gaps?',
  'Summarize the main approaches used across the closest prior art.',
];

interface RagPanelProps {
  activeContextText?: string;
  activePdfFile?: File | null;
}

export const RagPanel: React.FC<RagPanelProps> = ({
  activeContextText = '',
  activePdfFile = null,
}) => {
  const [question, setQuestion] = useState('');
  const [contextText, setContextText] = useState(activeContextText);
  const [showContext, setShowContext] = useState(false);
  const [topK, setTopK] = useState(5);
  const [ragData, setRagData] = useState<RagResponse | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  const ragQueryMutation = useRagQuery();
  const ragPdfMutation = useRagPdf();
  const isLoading = ragQueryMutation.isPending || ragPdfMutation.isPending;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText(null);

    const trimmed = question.trim();
    if (trimmed.length < 5) {
      setErrorText('Please enter a question of at least 5 characters.');
      return;
    }

    const onSuccess = (data: RagResponse) => {
      setRagData(data);
    };

    const onError = (err: unknown) => {
      setErrorText(err instanceof ApiError ? err.message : 'Failed to generate RAG analysis.');
    };

    if (activePdfFile && !contextText.trim()) {
      ragPdfMutation.mutate(
        { file: activePdfFile, question: trimmed, top_k: topK },
        { onSuccess, onError }
      );
    } else {
      ragQueryMutation.mutate(
        {
          question: trimmed,
          context_text: contextText.trim() || undefined,
          top_k: topK,
        },
        { onSuccess, onError }
      );
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto mt-10 glass-panel rounded-3xl p-6 sm:p-8 border border-indigo-500/30 shadow-2xl relative overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center">
            <MessageSquareCode className="w-5 h-5 text-indigo-400" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-100 font-heading">
              Ask Prior-Art AI (RAG)
            </h3>
            <p className="text-xs text-slate-400">
              Retrieves top FAISS prior-art patents and synthesizes grounded answers with citations
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span>Context Patents:</span>
          <select
            value={topK}
            onChange={(e) => setTopK(Number(e.target.value))}
            className="bg-slate-900 border border-slate-700 text-slate-200 rounded-lg px-2 py-1 focus:outline-none focus:border-indigo-500"
          >
            <option value={3}>Top 3</option>
            <option value={5}>Top 5</option>
            <option value={10}>Top 10</option>
          </select>
        </div>
      </div>

      {/* Quick Prompt Chips */}
      <div className="flex flex-wrap gap-2 mt-4">
        {QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => setQuestion(q)}
            className="text-xs px-3 py-1.5 rounded-full bg-slate-900/80 border border-slate-700/80 text-slate-300 hover:border-indigo-500/50 hover:text-indigo-300 transition-colors text-left"
          >
            {q}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a prior-art question (e.g., Does any patent use qubit superposition for neural inference?)"
            className="flex-1 bg-slate-900/90 border border-slate-700/80 rounded-xl px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
          />
          <button
            type="submit"
            disabled={isLoading}
            className="px-5 py-3 rounded-xl font-semibold bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white shadow-lg shadow-indigo-500/20 flex items-center justify-center gap-2 transition-all disabled:opacity-50 text-sm"
          >
            <Send size={16} />
            {isLoading ? 'Analyzing...' : 'Ask RAG'}
          </button>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-400">
          <button
            type="button"
            onClick={() => setShowContext((v) => !v)}
            className="text-indigo-400 hover:text-indigo-300 font-medium flex items-center gap-1.5"
          >
            <FileText size={13} />
            {showContext ? 'Hide invention context' : '+ Add optional invention description for comparison'}
          </button>
          {activePdfFile && !contextText.trim() && (
            <span className="text-emerald-400">Using uploaded PDF: {activePdfFile.name}</span>
          )}
        </div>

        {showContext && (
          <textarea
            value={contextText}
            onChange={(e) => setContextText(e.target.value)}
            rows={3}
            placeholder="Optional: paste your invention abstract or claims to compare against retrieved prior art..."
            className="w-full bg-slate-900/90 border border-slate-700/80 rounded-xl p-3 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 font-mono"
          />
        )}
      </form>

      {errorText && (
        <div className="mt-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm flex items-center gap-2">
          <AlertCircle size={16} />
          <span>{errorText}</span>
        </div>
      )}

      {ragData && !isLoading && (
        <div className="mt-6 space-y-5 pt-5 border-t border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 font-mono">
              <Sparkles size={12} />
              Model: {ragData.model_used}
            </span>
            <span className="text-slate-500">
              {ragData.retrieved_count} patents retrieved • {ragData.processing_time_ms.toFixed(0)} ms
            </span>
          </div>

          {ragData.used_fallback && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-300 text-xs">
              Gemini API key is not configured (`GEMINI_API_KEY`). Showing citation-grounded extractive synthesis from FAISS.
            </div>
          )}

          <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-5 text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
            {ragData.answer}
          </div>

          {ragData.citations.length > 0 && (
            <div className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <BookOpen size={14} className="text-indigo-400" />
                Retrieved Patent Citations ({ragData.citations.length})
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {ragData.citations.map((c) => (
                  <div
                    key={c.patent_id}
                    className="rounded-xl bg-slate-900/70 border border-slate-800 p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono text-indigo-400 font-semibold">
                        [{c.patent_id}]
                      </span>
                      <span className="text-xs font-mono text-emerald-400">
                        {Math.round(c.similarity_score * 100)}% match
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-100 line-clamp-1">{c.title}</p>
                    <p className="text-xs text-slate-400 line-clamp-2">{c.snippet}</p>
                    {(c.assignee || c.publication_date) && (
                      <p className="text-[11px] text-slate-500 pt-1">
                        {c.assignee || 'Unknown Assignee'} • {c.publication_date || 'N/A'}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
