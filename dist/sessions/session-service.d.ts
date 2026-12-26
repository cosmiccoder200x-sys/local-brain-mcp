import type Database from "better-sqlite3";
import type { ProjectContext } from "../core/project-context.js";
export interface CheckpointInput {
    title: string;
    objective: string;
    completed?: string[];
    failed?: string[];
    blockers?: string[];
    next?: string[];
    files?: string[];
    agent?: string;
    session_id?: string;
    expected_revision?: number;
}
export declare function saveCheckpoint(db: Database.Database, context: ProjectContext, input: CheckpointInput): {
    id: string;
    revision: number;
    branch: string;
    commit: string | null;
};
export declare function resumeCheckpoint(db: Database.Database, context: ProjectContext, id: string): {
    objective: string;
    completed: string[];
    failed: string[];
    blockers: string[];
    next: string[];
    files: string[];
    id: string;
    revision: number;
    title: string;
    agent: string;
    checkpoint_commit: string | null;
    current_commit: string | null;
    stale: boolean;
    created_at: string;
};
export declare function listSessions(db: Database.Database, context: ProjectContext): {
    id: string;
    title: string;
    agent: string;
    revision: number;
    stale: boolean;
    created_at: string;
}[];
//# sourceMappingURL=session-service.d.ts.map