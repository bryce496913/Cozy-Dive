# Working on Cozy Diver

## Vision and scope

Build a peaceful browser aquarium for relaxing exploration: enjoyable swimming, inviting scenery, no pressure. The player starts in an office, dives into a tank, and finds hidden passages to larger waters (outer reef, kelp forest, sea cave, under the ice and beyond). Things seen out there unlock for the tank. The current release is the v0.8 public beta; see [ROADMAP.md](docs/ROADMAP.md) for milestone status.

Follow the requested pass; do not add quests, combat, accounts, backends, multiplayer, or unrequested frameworks. The one agreed form of progression is gentle discovery, with no counters, currency, timers, scores or anything to lose. Use code-generated scenery and local assets; never depend on externally hosted runtime assets.

Desktop uses mouse and keyboard (pointer lock); touch-only devices use the touch scheme in [TOUCH_CONTROLS.md](docs/TOUCH_CONTROLS.md). Depth on every device comes only from swimming where you look: never add rise/sink keys or buttons.

## Authoritative art direction

[LOW_POLY_ART_DIRECTION.md](docs/LOW_POLY_ART_DIRECTION.md) is the permanent visual standard. Prior stylized-realism instructions are superseded for future art work; preserve historical reports. Migration Passes 015–028 are a new sequence. Preserve existing gameplay, saves and collision/animation contracts while replacing art in the assigned passes.

## Architecture conventions

- Keep `app/` focused on lifecycle and orchestration; no scene generation or settings markup there.
- Put procedural scenery and its disposal in `environment/`, renderer/camera/lighting in `rendering/`, and input capture in `controls/`.
- Keep swimming and settings logic independently testable without WebGL. Share configuration through `config/` rather than duplicating dimensions or spawn positions.
- Retain an environment-owned scene root. New environment loaders, fish entities, interactions, or customization should have explicit interfaces and lifecycles when introduced in later passes.
- Each system must own and clean up its listeners, GPU objects, animation callbacks, and DOM. Shared geometry/material ownership must avoid repeated disposal.
- Avoid per-frame object allocations, costly postprocessing, and unnecessary draw calls. Profile before adding heavy effects. Keep the pixel ratio capped.

## Coding standards

Use strict TypeScript with clear interfaces; no `any` or unexplained casts. Prefer small cohesive modules and named tuning values. Use npm and commit its lockfile. Run `npm run format` after edits; ESLint and Prettier are enforced by `npm run lint`.

Use seconds for movement time. Camera forward is -Z, positive yaw looks left, positive pitch looks up. Mouse event displacement is not a velocity: do not multiply it by delta time. Normalize combined movement, cap long frame gaps, keep yaw/pitch free of roll, and maintain clearance from all six aquarium boundaries. Never request pointer lock on load; use explicit player action. Pause on lock loss and clear held input.

Settings are local-only and must tolerate absent/corrupt/unavailable storage. Respect reduced-motion preferences. Keep UI unobtrusive and keyboard accessible; surface initialization and pointer-lock failures clearly.

## Testing expectations

Before completing a pass run:

```bash
npm run build
npm run test
npm run typecheck
npm run lint
```

Extend meaningful tests for new behavior. Prefer pure logic tests for simulation, bounds, input direction, and settings. Test frame-rate consistency and nontrivial boundary cases. Never replace gameplay validation with GPU screenshot equality tests or claim browser behavior based only on unit tests. If browser tooling is available, exercise actual rendering, pointer lock, key input, pause/resume, and preferences. Record browser/renderer limits honestly. Do not claim cross-browser or laptop performance without measuring it.

## Branches and releases

Read [RELEASE_FLOW.md](docs/RELEASE_FLOW.md) before touching `beta` or `production`.

- `main` is development. Work on a feature branch (e.g. `codex/<topic>` or `claude/<topic>`) and open a PR into `main`.
- `beta` is the public beta at **beta.cozydiver.com**; `production` is the V1 launch at **cozydiver.com**. They only receive promotion PRs (`main` → `beta` → `production`); never commit to them directly.
- A version bump (`package.json`, `package-lock.json`, the README version line) is its own PR into `main`, before promotion.
- CI (`.github/workflows/ci.yml`) must pass before any merge. Merge or promote only when the user asks.
- Never force-push. Preserve user changes; inspect status first. Do not create worktrees unless asked.

## Publishing (ChatGPT Sites)

Both sites are hosted on ChatGPT Sites and published by hand; there is no deploy automation. To publish, take the branch and commit the user names, run `npm ci`, then `npm run build:beta` (beta.cozydiver.com) or `npm run build:production` (cozydiver.com), and publish `dist/`. Afterwards Settings must show the version from that commit's `package.json`.

## Notes for each agent

- **Codex / ChatGPT:** this file is your instructions. Keep each pass reviewable, document architectural choices and known limitations, and update the roadmap only when scope changes are agreed.
- **Claude / Claude Code:** `CLAUDE.md` imports this file; follow it the same way.
- **All agents:** do not put model names or personal details in commits, PRs or docs. Historical pass reports in `docs/` describe what was true then; current behaviour is in the topic guides (e.g. TOUCH_CONTROLS.md, RELEASE_FLOW.md) and the code.
