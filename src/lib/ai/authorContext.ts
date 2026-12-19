export const AI_AUTHOR_CONTEXT_KEY = 'folio_ai_author_context_v1';

export interface AIAuthorContextRequest {
  bookId: string;
  instruction: string;
  createdAt: string;
}

export function stageAIAuthorContext(bookId: string, instruction: string): boolean {
  try {
    const request: AIAuthorContextRequest = { bookId, instruction, createdAt: new Date().toISOString() };
    localStorage.setItem(AI_AUTHOR_CONTEXT_KEY, JSON.stringify(request));
    return true;
  } catch {
    return false;
  }
}
