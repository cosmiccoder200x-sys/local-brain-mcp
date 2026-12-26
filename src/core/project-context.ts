import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import os from "node:os";

export interface ProjectContext {
  root: string;
  identity: string;
  dbPath: string;
  defaultDbPath: string;
  localId: string;
  branch: string;
  commit: string | null;
}

function git(root: string, ...args: string[]): string | null {
  try {
    return (
      execFileSync("git", args, {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        timeout: 5000,
      }).trim() || null
    );
  } catch {
    return null;
  }
}

/** Resolve the repository independently of an editor's launch directory.
 * Worktrees share the common Git directory but retain separate branch scopes.
 */
export function resolveProjectContext(
  directory = process.env.LOCAL_BRAIN_REPO_ROOT || process.cwd(),
): ProjectContext {
  const cwd = realpathSync(path.resolve(directory));
  const root = realpathSync(git(cwd, "rev-parse", "--show-toplevel") ?? cwd);
  const common = git(root, "rev-parse", "--git-common-dir");
  const identity = common ? realpathSync(path.resolve(root, common)) : root;
  const commit = git(root, "rev-parse", "--verify", "HEAD");
  const branch =
    git(root, "symbolic-ref", "--quiet", "HEAD")?.replace(
      /^refs\/heads\//,
      "",
    ) ?? (commit ? `detached:${commit}` : "unversioned");
  const hash = createHash("sha256").update(identity).digest("hex");
  const defaultDbPath = common
    ? path.join(identity, "brain.db")
    : path.join(
        os.homedir(),
        ".config",
        "local-brain",
        "projects",
        hash,
        "brain.db",
      );
  const dbPath = process.env.LOCAL_BRAIN_DB_PATH
    ? path.resolve(process.env.LOCAL_BRAIN_DB_PATH)
    : defaultDbPath;
  return {
    root,
    identity,
    dbPath,
    defaultDbPath,
    localId: hash.slice(0, 16),
    branch,
    commit,
  };
}

/** Return a read-only reachability snapshot for this operation; fail closed on Git errors. */
export function reachableCommits(context: ProjectContext): Set<string> {
  if (!context.commit) return new Set();
  try {
    const output = execFileSync("git", ["rev-list", context.commit], {
      cwd: context.root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 10000,
      maxBuffer: 32 * 1024 * 1024,
    });
    return new Set(output.trim().split("\n"));
  } catch {
    return new Set([context.commit]);
  }
}
