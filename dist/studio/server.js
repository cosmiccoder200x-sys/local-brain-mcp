import { createServer, } from "node:http";
import { randomBytes, timingSafeEqual } from "node:crypto";
import path from "node:path";
import { resolveProjectContext } from "../core/project-context.js";
import { getProjectDb, closeDb, branchFilter, safeReadFilter, forgetMemory, } from "../db.js";
import { learnMemory } from "../core/memory-service.js";
import { recallMemories } from "../recall.js";
import { listSessions, resumeCheckpoint, saveCheckpoint, } from "../sessions/session-service.js";
import { auditDatabase, exportMemories, undoDeprecation, } from "../storage/admin.js";
import { assertSafeText } from "../security/firewall.js";
import { HTML, CSS, JS } from "./ui.js";
const CATEGORIES = ["fix", "architecture", "convention", "bug", "manual"];
const STATUSES = ["active", "stale", "deprecated"];
const MAX_BODY = 24 * 1024;
class HttpError extends Error {
    status;
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}
function reply(res, status, data, type = "application/json; charset=utf-8") {
    res.writeHead(status, {
        "Content-Type": type,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
        "X-Frame-Options": "DENY",
        "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
        "Cross-Origin-Resource-Policy": "same-origin",
    });
    res.end(type.startsWith("application/json") ? JSON.stringify(data) : String(data));
}
async function readBody(req) {
    if (!/^application\/json(?:;|$)/i.test(req.headers["content-type"] ?? ""))
        throw new HttpError(415, "JSON required");
    if (Number(req.headers["content-length"] ?? 0) > MAX_BODY)
        throw new HttpError(413, "Request too large");
    let length = 0;
    const chunks = [];
    // The body is capped independently of Content-Length (including chunked clients).
    for await (const chunk of req) {
        const buf = Buffer.from(chunk);
        length += buf.length;
        if (length > MAX_BODY)
            throw new HttpError(413, "Request too large");
        chunks.push(buf);
    }
    let value;
    try {
        value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    }
    catch {
        throw new HttpError(400, "Invalid JSON");
    }
    if (!value || typeof value !== "object" || Array.isArray(value))
        throw new HttpError(400, "JSON object required");
    return value;
}
function idOf(value) {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1)
        throw new HttpError(400, "Invalid memory ID");
    return value;
}
/** The Studio uses the same repo-scoped services as CLI/MCP. No network listener beyond IPv4 loopback. */
export async function startStudio(repo, requestedPort = 0) {
    if (!Number.isInteger(requestedPort) ||
        requestedPort < 0 ||
        requestedPort > 65535)
        throw new Error("Invalid Studio port");
    const root = resolveProjectContext(repo).root;
    const token = randomBytes(32).toString("hex");
    let origin = "";
    const server = createServer(async (req, res) => {
        let db;
        try {
            if (req.headers.host !== origin.slice("http://".length) ||
                (req.headers.origin && req.headers.origin !== origin) ||
                req.headers["sec-fetch-site"] === "cross-site")
                throw new HttpError(403, "Forbidden origin");
            const url = new URL(req.url ?? "/", origin);
            if (url.origin !== origin)
                throw new HttpError(403, "Forbidden origin");
            if (req.method === "GET" && url.pathname === "/")
                return reply(res, 200, HTML, "text/html; charset=utf-8");
            if (req.method === "GET" && url.pathname === "/studio.css")
                return reply(res, 200, CSS, "text/css; charset=utf-8");
            if (req.method === "GET" && url.pathname === "/studio.js")
                return reply(res, 200, JS, "text/javascript; charset=utf-8");
            const auth = Buffer.from(req.headers.authorization ?? "");
            const expected = Buffer.from("Bearer " + token);
            if (auth.length !== expected.length || !timingSafeEqual(auth, expected))
                throw new HttpError(401, "Open Studio using the private link printed in your terminal");
            if (!url.pathname.startsWith("/api/"))
                throw new HttpError(404, "Not found");
            if (req.method !== "GET" && req.method !== "POST")
                throw new HttpError(405, "Method not allowed");
            const body = req.method === "POST" ? await readBody(req) : {};
            // Resolve after async body reading: never reuse stale branch reachability.
            const context = resolveProjectContext(root);
            db = getProjectDb(context);
            const scope = branchFilter(db) + safeReadFilter(db);
            if (req.method === "GET" && url.pathname === "/api/overview") {
                const counts = db
                    .prepare("SELECT status,count(*) AS count FROM memories WHERE 1=1 " +
                    scope +
                    " GROUP BY status")
                    .all();
                const agents = db
                    .prepare("SELECT agent,count(*) AS count FROM memories WHERE 1=1 " +
                    scope +
                    " GROUP BY agent ORDER BY count DESC LIMIT 30")
                    .all();
                return reply(res, 200, {
                    project: path.basename(root),
                    branch: context.branch,
                    commit: context.commit?.slice(0, 12),
                    counts,
                    agents,
                    audit: auditDatabase(db).integrity,
                });
            }
            if (req.method === "GET" && url.pathname === "/api/memories") {
                const status = url.searchParams.get("status") ?? "active", category = url.searchParams.get("category") ?? "";
                if ((status !== "all" && !STATUSES.includes(status)) ||
                    (category && !CATEGORIES.includes(category)))
                    throw new HttpError(400, "Invalid filter");
                const before = Number(url.searchParams.get("before") ?? Number.MAX_SAFE_INTEGER);
                if (!Number.isSafeInteger(before) || before < 1)
                    throw new HttpError(400, "Invalid cursor");
                const rows = db
                    .prepare("SELECT id,category,summary,file_path,agent,status,confidence,importance_level,contradiction_flag,updated_at FROM memories WHERE id < ? AND (?='all' OR status=?) AND (?='' OR category=?) " +
                    scope +
                    " ORDER BY id DESC LIMIT 51")
                    .all(before, status, status, category, category);
                return reply(res, 200, {
                    rows: rows.slice(0, 50),
                    next: rows.length > 50 ? rows[49].id : null,
                });
            }
            if (req.method === "GET" && url.pathname === "/api/memory") {
                const id = idOf(Number(url.searchParams.get("id")));
                const row = db
                    .prepare("SELECT id,category,content,summary,file_path,files,agent,status,confidence,importance_level,contradiction_flag,validation_count,created_at,updated_at FROM memories WHERE id=? " +
                    scope)
                    .get(id);
                if (!row)
                    throw new HttpError(404, "Memory not available");
                return reply(res, 200, row);
            }
            if (req.method === "POST" && url.pathname === "/api/search") {
                if (typeof body.query !== "string" ||
                    !body.query.trim() ||
                    body.query.length > 1000)
                    throw new HttpError(400, "Enter a query of up to 1000 characters");
                assertSafeText(body.query);
                const result = await recallMemories(db, {
                    query: body.query,
                    max_items: 10,
                    mode: body.mode === "vector" ? "vector" : "hybrid",
                });
                return reply(res, 200, {
                    rows: result.memories.map((m) => ({
                        id: m.id,
                        category: m.category,
                        summary: m.summary,
                        file_path: m.file_path,
                        agent: m.agent,
                        status: m.status,
                        confidence: m.confidence,
                        rank_score: m.rank_score,
                        explanation: m.explanation,
                    })),
                    tokens: result.total_tokens,
                });
            }
            if (req.method === "POST" && url.pathname === "/api/learn") {
                if (typeof body.lesson !== "string" ||
                    (body.category !== undefined &&
                        !CATEGORIES.includes(String(body.category))) ||
                    (body.filePath !== undefined && typeof body.filePath !== "string"))
                    throw new HttpError(400, "Invalid lesson");
                const result = learnMemory(db, context, {
                    lesson: body.lesson,
                    category: body.category,
                    filePath: body.filePath,
                    agent: "studio",
                });
                return reply(res, 200, { id: result.id, merged: result.merged });
            }
            if (req.method === "POST" &&
                ["/api/deprecate", "/api/undo"].includes(url.pathname)) {
                const id = idOf(body.id);
                const visible = db
                    .prepare("SELECT id FROM memories WHERE id=? " + scope)
                    .get(id);
                if (!visible)
                    throw new HttpError(404, "Memory not available");
                return reply(res, 200, url.pathname.endsWith("undo")
                    ? { restored: undoDeprecation(db, context, id) }
                    : { count: forgetMemory(db, { id }).count });
            }
            if (req.method === "GET" && url.pathname === "/api/sessions")
                return reply(res, 200, listSessions(db, context));
            if (req.method === "GET" && url.pathname === "/api/session")
                return reply(res, 200, resumeCheckpoint(db, context, url.searchParams.get("id") ?? ""));
            if (req.method === "POST" && url.pathname === "/api/checkpoint")
                return reply(res, 200, saveCheckpoint(db, context, {
                    ...body,
                    agent: "studio",
                }));
            if (req.method === "GET" && url.pathname === "/api/export")
                return reply(res, 200, exportMemories(db, context));
            throw new HttpError(404, "Not found");
        }
        catch (error) {
            if (!res.headersSent && !res.destroyed)
                reply(res, error instanceof HttpError ? error.status : 400, {
                    error: error instanceof HttpError
                        ? error.message
                        : "Operation rejected or unavailable. Check input, repository and memory policy.",
                });
        }
        finally {
            if (db)
                closeDb(db);
        }
    });
    server.requestTimeout = 10000;
    server.headersTimeout = 5000;
    server.maxHeadersCount = 50;
    await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(requestedPort, "127.0.0.1", () => {
            server.off("error", reject);
            resolve();
        });
    });
    origin = "http://127.0.0.1:" + server.address().port;
    return { server, origin, url: origin + "/#" + token };
}
//# sourceMappingURL=server.js.map