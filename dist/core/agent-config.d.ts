import type { ProjectContext } from "./project-context.js";
declare const TARGETS: {
    readonly "claude-code": {
        readonly file: ".mcp.json";
        readonly key: "mcpServers";
    };
    readonly cursor: {
        readonly file: ".cursor/mcp.json";
        readonly key: "mcpServers";
    };
    readonly copilot: {
        readonly file: ".vscode/mcp.json";
        readonly key: "servers";
    };
};
export type ConfigAgent = keyof typeof TARGETS;
export declare function projectAgentConfig(context: ProjectContext, agent: string, serverPath: string, write?: boolean): {
    file: string;
    configured: boolean;
    config: {
        [x: string]: {
            [x: string]: {
                type?: string | undefined;
                command: string;
                args: string[];
                env: {
                    LOCAL_BRAIN_REPO_ROOT: string;
                    LOCAL_BRAIN_DB_PATH: string;
                    LOCAL_BRAIN_AGENT: string;
                };
            };
        };
    };
};
export declare function inspectAgentConfig(context: ProjectContext, serverPath: string): {
    agent: string;
    state: string;
}[];
export {};
//# sourceMappingURL=agent-config.d.ts.map