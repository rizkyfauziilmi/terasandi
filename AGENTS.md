<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Git & Pull Request Conventions

### Commits

- Use Conventional Commits: `<type>(<scope>): <summary>` (e.g., `fix(auth): handle expired session tokens`).
- Allowed types: `feat`, `fix`, `refactor`, `chore`, `docs`, `test`, `perf`.
- Write the summary in imperative mood, lowercase after the colon, under 72 characters, with no trailing period.
- Keep each commit focused on a single logical change; do not mix formatting with logic changes.

### Pull Requests & Branches

- Branch from `main` using `feat/<short-name>` or `fix/<issue-id>-<short-name>`.
- Keep PRs scoped to the requested task and avoid touching unrelated files.
- Run all relevant tests, linters, and typechecks before finishing; report exact commands run and results.
- Update relevant docs or tests when user-facing behavior or public APIs change.
- Include `Closes #<issue>` in the PR body when resolving an issue.
