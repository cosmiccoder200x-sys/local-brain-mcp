/** Reciprocal-rank signal plus original engineering metadata score. */
export function fuseRanks(score, vectorRank, lexicalRank) {
    const vector = 1 / (60 + vectorRank);
    const lexical = lexicalRank === undefined ? 0 : 1 / (60 + lexicalRank);
    return Math.round((score * 0.86 + (vector + lexical) * 4.2) * 1000) / 1000;
}
//# sourceMappingURL=rank-fusion.js.map