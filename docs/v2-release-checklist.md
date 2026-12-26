# Local Brain v2 release candidate

## Scope
v2.0.0-rc.1 is a candidate, not a published stable release. Phases 1–3 establish
local repository ownership, firewall and branch scoping. Phases 4–6 introduce
hybrid recall, revisioned checkpoints and administration. Phases 7–9 introduce
Studio, project editor setup and release validation.

## Release gate
- [ ] Review and merge stacked PRs in order (or rebase dependent PRs if necessary).
- [ ] Confirm all six CI jobs on Node 22/24 and Linux/Windows/macOS.
- [ ] Run `npm ci`, `npm test`, `npm run lint`, `npm run typecheck`.
- [ ] Run `npm run benchmark`, `npm run eval`, `npm run eval:hybrid`.
- [ ] Run `npm run smoke:package`; verify the packed CLI and Studio assets.
- [ ] Review dependency security advisories (`npm audit --omit=dev` with npm registry access).
- [ ] Install the release candidate in a disposable repository. Test real MCP
  clients with the exact editor version (Claude Code, Cursor and VS Code Copilot).
- [ ] Start Studio; verify search, branch switching, learning/deprecating/undo,
  checkpoint handoff, keyboard navigation and responsive/mobile-sized viewport.
- [ ] Test upgrade from a real v1 database with a disposable copy and check the
  pre-migration snapshot. Keep the original file and WAL data protected.
- [ ] Review backup/restore limitations and recovery instructions.
- [ ] After owner approval, tag and publish an npm prerelease; only promote stable
  once client compatibility, accessibility, privacy and workload testing pass.

## Threat model
Studio is a local process, not a hosted multi-user service. It binds to IPv4
loopback, serves no private data without an ephemeral token, disallows foreign
Origins/Hosts and cross-site requests and uses no third-party scripts. The private
link is a capability; do not share it, expose via a tunnel or run behind a proxy.
A malicious process or extension with access to the user account may still read
the database or private link. Firewalls use heuristics, not a complete DLP system.
Do not store credentials or sensitive transcripts. Backups are not sanitized or
encrypted by default. Agent names and checkpoints are self-reported.
No automated npm publication or Vercel deployment is configured.

## Limitations
Studio supplies browse/search, provenance, create/deprecate/undo, checkpoint
creation/view, diagnostics and filtered export. CLI remains the interface for
full backups, restore, import, hard delete and checkpoint revision updates.
The existing global editor init remains compatible; new project setup supports
three specifically targeted JSON clients and does not auto-edit TOML/JSONC.
Retrieval evaluation is synthetic; token counts are approximate, and very large
repositories need real-workload performance profiling before a stable release.
