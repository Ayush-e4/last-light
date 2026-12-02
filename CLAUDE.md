# Last Light: project rules

These rules apply to every change in this repository. They override global defaults.

## GitHub account

- Use the **Ayush-e4** GitHub account for everything in this repo: pushes, PRs, merges, comments.
- Never use `ayushtxp` here, and never run `gh auth switch` (another session on this PC relies on
  `ayushtxp` being the active account). Instead, prefix `gh` commands with
  `GH_TOKEN=$(gh auth token --user Ayush-e4)`. Never print the token.
- The `origin` remote is pinned to `https://Ayush-e4@github.com/Ayush-e4/last-light.git`.
- Commits use the repo-local identity (`Ayush-e4`). Do not change it.
- Never mention Claude or AI tools in commits, PR titles/bodies, or comments. No `Co-Authored-By`
  trailers. The repo is public.

## Branches and pull requests

- `master` is the only long-lived branch. Never commit directly to it.
- Every change goes through a short-lived branch and a pull request, which is then squash-merged.
  Merge only when Ayush says so.
- Branch names: `feat/...`, `fix/...`, `chore/...`, `docs/...`, `test/...`, `refactor/...`, `perf/...`.
- One logical change per PR. Keep PRs small and focused.

## What matters most

Last Light is about the experience: a globe that turns smoothly and a sunset that is always
playing. **Speed and efficiency come first.**

- Ship as little JavaScript as possible. Server components by default; `"use client"` only where
  the browser is needed (the globe, the player).
- The globe is our own WebGL2, no 3D library. Keep it at 60 fps on a mid-range phone: no
  per-frame allocations, no layout reads in the render loop, textures sized to the screen.
- Never block the first paint on video, textures or network: show the page, then fill it in.
- Measure before and after any change that could affect speed.

## Code rules

- **No file longer than 300 lines.** Split modules before they reach the limit.
- Use the latest **stable / LTS** versions of languages and libraries. If a version is very new
  or its status is uncertain, verify it works with the rest of the toolchain before adopting it.
- TypeScript is strict. No `any`, no non-null assertions on fallible paths.
- Readable code: clear names, small functions, comments only where intent isn't obvious.
- Every file is formatted with Prettier and passes ESLint with zero warnings.
- Handle errors explicitly; a failure the person would notice must show them something useful.
- Each module has one responsibility.

## Testing

- New behaviour ships with tests. Bug fixes ship with a test that reproduces the bug.
- Unit tests: Vitest. End-to-end: Playwright.
- Lint, typecheck, unit tests, build and end-to-end tests must pass before a PR is merged.

## When unsure

- Ask before making product decisions, adding major dependencies, or anything hard to reverse.
