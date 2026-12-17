import { useMutation } from '@tanstack/react-query';
import { apiClient } from '../api/api';
import { RagResponse } from '../types/patent';

export const useRagQuery = () => {
  return useMutation<
    RagResponse,
    Error,
    { question: string; context_text?: string; top_k?: number }
  >({
    mutationFn: async ({ question, context_text, top_k = 5 }) => {
      const response = await apiClient.post<RagResponse>('/rag/', {
        question,
        context_text: context_text || undefined,
        top_k,
      });
      return response.data;
    },
  });
};

export const useRagPdf = () => {
  return useMutation<
    RagResponse,
    Error,
    { file: File; question: string; top_k?: number }
  >({
    mutationFn: async ({ file, question, top_k = 5 }) => {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('question', question);
      formData.append('top_k', top_k.toString());
      const response = await apiClient.post<RagResponse>('/rag/pdf', formData);
      return response.data;
    },
  });
};
