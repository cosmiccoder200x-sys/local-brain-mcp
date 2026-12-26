import { estimateTokens } from "../embeddings.js";

export function boundedText(text: string, maxTokens: number): string {
  if (estimateTokens(text) <= maxTokens) return text;
  return text.slice(0, Math.max(0, maxTokens * 4 - 3)) + "...";
}
export function recallHeader(query: string): string {
  return `## Brain Recall: "${boundedText(query.replace(/\s+/g, " "), 32)}"`;
}
