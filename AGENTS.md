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

- Do not commit, push, open a PR, merge, or tag unless the user asks for it. Make the change and report what is uncommitted.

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

### Releases & Image Tags

- Every user-facing change bumps `version` in `package.json` in the same PR before merge. `feat` bumps the minor, `fix` and smaller changes bump the patch, and breaking changes bump the major.
- Bump `version` in `package.json` in its own `chore(release): bump version to <version>` commit before tagging. `feat` bumps the minor, `fix` and smaller changes bump the patch, and breaking changes bump the major. The tag must match that version.
- `publish` in `ci.yml` tags both `ghcr.io/rizkyfauziilmi/terasandi` and `-migrator`: `latest` plus `sha-<short>` on every push to `main`, and `v<version>` plus `sha-<short>` when a git tag is pushed.
- Cut a release by tagging the commit on `main` and pushing the tag: `git tag -a v1.2.3 -m "v1.2.3" && git push origin v1.2.3`.
- Tag names must start with `v`, or `publish` is skipped. A tag push does not move `latest`.
- Pin a deployment with `TERASANDI_TAG=v1.2.3` in `.env.production`, then rerun `install.sh` or `compose pull`.
- Merge PRs by hand. Auto-merge used `GITHUB_TOKEN`, and those pushes do not start workflows, so `publish` never ran.
