import { type IncomingMessage, type ServerResponse } from "node:http";
/** The Studio uses the same repo-scoped services as CLI/MCP. No network listener beyond IPv4 loopback. */
export declare function startStudio(repo: string, requestedPort?: number): Promise<{
    server: import("http").Server<typeof IncomingMessage, typeof ServerResponse>;
    origin: string;
    url: string;
}>;
//# sourceMappingURL=server.d.ts.map