import { estimateTokens } from "../embeddings.js";
export function boundedText(text, maxTokens) {
    if (estimateTokens(text) <= maxTokens)
        return text;
    return text.slice(0, Math.max(0, maxTokens * 4 - 3)) + "...";
}
export function recallHeader(query) {
    return `## Brain Recall: "${boundedText(query.replace(/\s+/g, " "), 32)}"`;
}
//# sourceMappingURL=token-budget.js.map