<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Commands

- Setup: `cp .env.example .env`, set `BETTER_AUTH_SECRET`, then `pnpm db:up && pnpm storage:up && pnpm redis:up && pnpm db:push`, then `pnpm dev`.
- Verify with `pnpm check` (`format:check` -> `lint` -> `build`). There is no separate typecheck script; `next build` is the typecheck.
- Tests: `pnpm test` runs unit + integration. `pnpm test:unit` is Vitest on co-located `*.test.ts`; `pnpm test:integration` uses real Postgres; `pnpm test:e2e` runs Playwright against a production build. Integration and e2e create and migrate their own databases (`terasandi_test`, `terasandi_e2e`) from `DATABASE_URL`, so they never touch development data. Install the browser once with `pnpm exec playwright install chromium`.
- Sync tests on every change: update affected tests in the same change—co-located `*.test.ts` for schemas/helpers, `tests/integration/*.test.ts` for queries/settings/DB behavior, and `tests/e2e/*.spec.ts` for user-visible flows. Add tests for new behavior, update existing expectations/fixtures, and run the matching `pnpm test:*` suite plus `pnpm check`.
- `pnpm format` fixes formatting. Prettier also sorts Tailwind classes using `src/app/globals.css`.
- `.githooks/pre-commit` runs `pnpm check` on every commit (`prepare` sets `core.hooksPath`). Expect a full build per commit.

## Architecture

- Single Next.js 16 App Router app, pnpm, no monorepo. `@/*` maps to `src/*`.
- `src/proxy.ts` is Next 16's renamed middleware; its `config.matcher` is the list of guarded routes. Do not add `middleware.ts`.
- Route groups: `(app)` authenticated drive/settings/shared/starred, `(auth)` login and onboarding, `s/[token]` public share page, `api/auth/[...all]` Better Auth handler.
- Mutations are Server Actions (`src/app/(app)/actions.ts`, `src/app/(auth)/onboarding/actions.ts`); queries live in `src/lib/queries/*`.
- Next 16 is configured with `output: "standalone"`, `cacheComponents`, and `partialPrefetching`. Request APIs are async: `await headers()`.

## Data and migrations

- Schema: `src/db/schema.ts`. Config: `drizzle.config.ts`. Generated SQL and snapshots are committed in `drizzle/`.
- Schema change: `pnpm db:generate`, review the SQL, then `pnpm db:migrate`. Commit the generated files with the schema change.
- `pnpm db:push` is for throwaway local databases only; it records no history.
- The app image never migrates. Production migrations run from the separate `-migrator` image via `pnpm prod:migrate`.

## Storage and auth invariants

- File bytes never pass through the app: uploads use a presigned POST (size limit signed into the policy), reads use a presigned GET. `S3_ENDPOINT` must be reachable from the browser, not just the server.
- Objects are keyed `${userId}/${fileId}.${extension}`; the extension decides the stored content type, so keep it. Database cascades do not delete S3 objects; user removal is handled by the prefix delete in the Better Auth after-hook in `src/lib/auth/server.ts`.
- Public sign-up is disabled. Onboarding creates the first user, who becomes the root admin and cannot be demoted or removed (guards in `src/lib/auth/server.ts`). Reuse `isAdmin` and `getRootUserId` instead of re-checking roles.
- Share page views (`share:view:`) and password attempts (`share:fail:`) are rate-limited in Redis (`REDIS_URL`), and app settings are cached under `settings:app` (invalidated on update). Redis failing does not block anything: limits fail open, and settings reads fall back to Postgres.

## UI

- shadcn/ui is built on Base UI (`@base-ui/react`), not Radix. Primitives live in `src/components/ui`; aliases and the `base-nova` style come from `components.json`.
- `DESIGN.md` is the design source of truth. Use the CSS variable tokens from `src/app/globals.css`, never raw color values.
- Every user-editable input belongs to a form driven by `react-hook-form` + `zodResolver`. Validate on the client with zod and again in the Server Action; do not parse `FormData` by hand.
- Keep each zod schema in a `<name>-schema.ts` file next to its component and export the inferred values type. Build fields with `Field`/`FieldLabel`/`FieldError`, set `data-invalid` on `Field` and `aria-invalid` on the control.
- Filters, selection checkboxes, file pickers, and one-shot action selects are not forms; leave them uncontrolled.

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

- Every application code change bumps `version` in `package.json` in the same PR before merge. `feat` bumps the minor, `fix` and smaller changes bump the patch, and breaking changes bump the major.
- Bump `version` only when application code changes; docs, scripts, deploy files, and CI changes do not.
- Bump `version` in `package.json` in its own `chore(release): bump version to <version>` commit before tagging. `feat` bumps the minor, `fix` and smaller changes bump the patch, and breaking changes bump the major. The tag must match that version.
- `publish` in `ci.yml` runs only when a `v*` tag is pushed, and tags both `ghcr.io/rizkyfauziilmi/terasandi` and `-migrator`: `latest`, `v<version>`, and `sha-<short>`.
- Cut a release by tagging the commit on `main` and pushing the tag: `git tag -a v1.2.3 -m "v1.2.3" && git push origin v1.2.3`.
- Tag names must start with `v`, or `publish` is skipped. `latest` follows the most recently pushed tag, so pushing an older tag moves it back.
- Pin a deployment with `TERASANDI_TAG=v1.2.3` in `.env.production`, then rerun `install.sh` or `compose pull`.
- Merge PRs by hand. Auto-merge used `GITHUB_TOKEN`, and those pushes do not start workflows, so `publish` never ran.
