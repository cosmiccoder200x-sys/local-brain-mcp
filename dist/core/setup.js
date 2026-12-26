import { existsSync, readFileSync, writeFileSync, renameSync, unlinkSync, mkdirSync, statSync, } from "node:fs";
import { randomUUID } from "node:crypto";
import path from "node:path";
function isObject(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
}
export function configureEditor(file, key, name, entry) {
    const old = existsSync(file) ? readFileSync(file, "utf8") : null;
    const config = old === null ? {} : JSON.parse(old);
    if (!isObject(config))
        throw new Error("Editor configuration must be an object");
    const servers = config[key] ?? {};
    if (!isObject(servers))
        throw new Error("Editor server settings must be an object");
    config[key] = { ...servers, [name]: entry };
    mkdirSync(path.dirname(file), { recursive: true });
    const temporary = file + "." + randomUUID() + ".tmp";
    if (old !== null)
        writeFileSync(file + "." + randomUUID() + ".local-brain.bak", old, {
            mode: 0o600,
            flag: "wx",
        });
    try {
        writeFileSync(temporary, JSON.stringify(config, null, 2) + "\n", {
            mode: old === null ? 0o600 : statSync(file).mode & 0o777,
            flag: "wx",
        });
        renameSync(temporary, file);
    }
    finally {
        if (existsSync(temporary))
            unlinkSync(temporary);
    }
}
//# sourceMappingURL=setup.js.map