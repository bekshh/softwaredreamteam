# Hypothetical background-agent task for Issue #2

Objective: add regression protection for 121-minute duration feedback without changing booking decisions.
Prerequisite: use the commit with approved feedback wording and a fresh isolated branch `test/121-minute-regression`. In this prepared project the test already exists; this is the requested hypothetical task, not a second agent execution.

Allowed writes: `src/lib/duration-feedback.test.ts`, `evidence/agent-tests.txt`, `evidence/agent.diff` only. Read access: project source, package.json/lockfile, issue #1/#2 acceptance criteria. Do not change existing tests or production code. Use fictional fixtures only.
Runtime: Node 24, npm, installed locked dependencies; maximum 15 minutes. Use an isolated disposable worktree/container, non-root user, repository-only write access, no host home-directory mounts and network disabled. Dependency installation, if needed, is performed by the human before launching the sandbox.
Allowed commands: `git status`, `git diff`, `git log`, `rg`, file inspection, `npm test -- src/lib/duration-feedback.test.ts`, `npm test`, `npm run typecheck`, `npm run build`, `npm run lint`, and local commits on the designated branch. Do not run untrusted scripts outside this known project.
Forbidden: secrets, credentials, production data or endpoints, deployment, package updates, destructive shell commands, force-push, direct writes/merges to main, contacting third parties. No repository secrets or write-scoped cloud credentials enter the sandbox.

Test requirements: reject 121; include requested duration, 120-minute maximum and correction; preserve booking values and references; existing 0/120/overlap/blocked/adjacency cases remain green. Run once against old wording to demonstrate a meaningful expected failure, then against approved wording to pass. Never weaken a test merely to get green.
Deliver: branch name and commit ID, unified diff, commands/exit codes/logs and reviewable PR description. A human publishes the branch and opens a draft PR using those artifacts; the offline agent cannot claim a remote PR exists. Record the actual PR URL after publication.

Human gate: a teammate other than the author reviews the diff, independently reruns checks, verifies each AI claim and approves. Require all checks, resolved comments and approval before merge. On timeout, failure or uncertainty return NO MERGE with logs.
Rollback: before merge close the PR and retain evidence; after merge create a revert branch with `git revert <merge-or-squash-commit>`, run checks, request independent approval and merge the revert PR. Never reset or force-push shared main.
