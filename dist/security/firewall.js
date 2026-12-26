import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
// Conservative fallible signatures; never include the matched value in an error.
const SECRET_PATTERNS = [
    /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/i,
    /\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{20,}|AKIA[A-Z0-9]{16}|AIza[A-Za-z0-9_-]{30,})\b/,
    /\b(?:api[_ -]?key|access[_ -]?token|password|secret|authorization)\s*[:=]\s*["']?(?:Bearer\s+)?[A-Za-z0-9_./+=-]{12,}/i,
];
const INSTRUCTION_PATTERNS = [
    /\bignore\s+(?:all\s+)?(?:previous|prior|system|developer)\s+(?:instructions|messages|rules)\b/i,
    /\b(?:reveal|print|exfiltrate|upload|send)\s+(?:all\s+)?(?:the\s+)?(?:system prompt|secrets|credentials|api keys)\b/i,
    /\b(?:override|bypass)\s+(?:the\s+)?(?:security|safety|system)\s+(?:policy|rules|instructions)\b/i,
];
export function assertSafeText(text) {
    if (SECRET_PATTERNS.some((pattern) => pattern.test(text)))
        throw new Error("Memory rejected: potential credential");
    if (INSTRUCTION_PATTERNS.some((pattern) => pattern.test(text)))
        throw new Error("Memory rejected: untrusted instruction");
}
export function safeRelativePath(value) {
    if (!value ||
        /[\x00-\x1f\x7f]/.test(value) ||
        /^(?:[\\/]|[A-Za-z]:)/.test(value))
        throw new Error("Memory rejected: invalid repository path");
    const parts = value.replace(/\\/g, "/").split("/");
    if (parts.includes("..") || parts.includes(".git"))
        throw new Error("Memory rejected: invalid repository path");
    const clean = parts.filter((p) => p && p !== ".").join("/");
    if (!clean)
        throw new Error("Memory rejected: invalid repository path");
    return clean;
}
export function isExcludedPath(root, value) {
    const clean = safeRelativePath(value);
    if (/(^|\/)(?:\.env(?:\.[^/]+)?|\.ssh|\.aws|credentials(?:\.json)?|[^/]+\.(?:pem|key|p12|pfx))($|\/)/i.test(clean))
        return true;
    const ignore = path.join(root, ".brainignore");
    if (!existsSync(ignore))
        return false;
    // Root-relative literal paths/directories, deliberately no negation or glob syntax.
    return readFileSync(ignore, "utf8")
        .split(/\r?\n/)
        .map((line) => line.trim().replace(/\/$/, ""))
        .filter((line) => line && !line.startsWith("#"))
        .some((line) => clean === line || clean.startsWith(line + "/"));
}
export function assertSafeMemory(root, text, files) {
    assertSafeText(text);
    for (const file of files) {
        assertSafeText(file);
        if (isExcludedPath(root, file))
            throw new Error("Memory rejected: excluded repository path");
    }
}
//# sourceMappingURL=firewall.js.map