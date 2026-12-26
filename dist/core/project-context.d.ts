export interface ProjectContext {
    root: string;
    identity: string;
    dbPath: string;
    defaultDbPath: string;
    localId: string;
    branch: string;
    commit: string | null;
}
/** Resolve the repository independently of an editor's launch directory.
 * Worktrees share the common Git directory but retain separate branch scopes.
 */
export declare function resolveProjectContext(directory?: string): ProjectContext;
/** Return a read-only reachability snapshot for this operation; fail closed on Git errors. */
export declare function reachableCommits(context: ProjectContext): Set<string>;
//# sourceMappingURL=project-context.d.ts.map