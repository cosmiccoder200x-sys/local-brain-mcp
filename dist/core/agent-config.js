import { existsSync, lstatSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { configureEditor } from "./setup.js";
const TARGETS = {
    "claude-code": { file: ".mcp.json", key: "mcpServers" },
    cursor: { file: ".cursor/mcp.json", key: "mcpServers" },
    copilot: { file: ".vscode/mcp.json", key: "servers" },
};
export function projectAgentConfig(context, agent, serverPath, write = false) {
    if (!Object.hasOwn(TARGETS, agent))
        throw new Error("Supported project configs: claude-code, cursor, copilot");
    const target = TARGETS[agent];
    const name = "local-brain-" + context.localId;
    const file = path.join(context.root, target.file);
    // Local-only paths should not be committed: output preview by default.
    const entry = {
        command: process.execPath,
        args: [serverPath],
        env: {
            LOCAL_BRAIN_REPO_ROOT: context.root,
            LOCAL_BRAIN_DB_PATH: context.dbPath,
            LOCAL_BRAIN_AGENT: agent,
        },
        ...(agent === "copilot" ? { type: "stdio" } : {}),
    };
    if (write) {
        // Never follow a symlink into a different project when modifying editor files.
        let current = context.root;
        for (const part of target.file.split("/")) {
            current = path.join(current, part);
            try {
                if (lstatSync(current).isSymbolicLink())
                    throw new Error("Editor config symlink not supported");
            }
            catch (error) {
                if (error.code !== "ENOENT")
                    throw error;
            }
        }
        configureEditor(file, target.key, name, entry);
    }
    return {
        file,
        configured: write,
        config: { [target.key]: { [name]: entry } },
    };
}
export function inspectAgentConfig(context, serverPath) {
    const targets = Object.entries(TARGETS).map(([agent, target]) => {
        const file = path.join(context.root, target.file);
        if (!existsSync(file))
            return { agent, state: "missing" };
        try {
            const rel = path.relative(context.root, realpathSync(file));
            if (rel.startsWith("..") || path.isAbsolute(rel))
                return { agent, state: "external" };
            const data = JSON.parse(readFileSync(file, "utf8"));
            const entry = data?.[target.key]?.["local-brain-" + context.localId];
            if (!entry)
                return { agent, state: "not-configured" };
            const matches = entry.env?.LOCAL_BRAIN_REPO_ROOT === context.root &&
                entry.env?.LOCAL_BRAIN_DB_PATH === context.dbPath &&
                entry.env?.LOCAL_BRAIN_AGENT === agent &&
                entry.args?.[0] === serverPath &&
                entry.command === process.execPath;
            return { agent, state: matches ? "configured" : "mismatch" };
        }
        catch {
            return { agent, state: "invalid" };
        }
    });
    return targets;
}
//# sourceMappingURL=agent-config.js.map