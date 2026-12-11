# Branches and releases

Cozy Diver has three long-lived branches. A change moves through them in order.

```
feature branch ──PR──▶ main ──PR──▶ beta ──PR──▶ production
                 (develop,     (public test,        (V1 launch,
                  test locally) beta.cozydiver.com)  cozydiver.com)
```

| Branch       | Purpose                                                    | Built with                      | Goes live at         |
| ------------ | ---------------------------------------------------------- | ------------------------------- | -------------------- |
| `main`       | Development and local testing. Every feature lands here.   | `npm run dev` / `npm run build` | Nowhere (local only) |
| `beta`       | What public testers play. Promoted from `main` when ready. | `npm run build:beta`            | beta.cozydiver.com   |
| `production` | The V1 launch. Promoted from `beta` when it is good.       | `npm run build:production`      | cozydiver.com        |

Both sites are hosted on ChatGPT Sites.

## The flow

1. **Develop.** Work on a feature branch (e.g. `codex/<topic>`), open a PR into `main`, and merge it once CI passes and it has been tried locally (`npm run dev`, or `npm run build && npx vite preview`).
2. **Promote to beta.** When `main` is ready for public testing, open a PR from `main` into `beta`. CI runs on it; merge it to release a new beta. Before promoting, bump the version in its own PR into `main` (`package.json`, `package-lock.json` and the README's version line, e.g. `0.8.0-beta.3`), so the merged branch carries the version it ships as.
3. **Promote to production.** When a beta is good, open a PR from `beta` into `production` and merge it to release.
4. **Fixes go the same way.** A fix for beta or production is made on a feature branch into `main` and promoted, so no branch ever has a change the one before it lacks. Only in an emergency, fix `production` directly, then bring the fix back into `beta` and `main` straight away.

Never commit directly to `beta` or `production`; they only receive promotion PRs.

## CI

`.github/workflows/ci.yml` runs `build`, `typecheck`, `lint` and `test` on every PR into, and push to, `main`, `beta` and `production`.

## Builds and saves

Beta and production both build for the site root; they differ only in their version, read from `package.json` (shown in Settings and stamped on model requests). `COZY_VERSION` overrides it for a one-off staging build only; releases do not use it. beta.cozydiver.com and cozydiver.com are separate origins, so testers' beta saves (sightings, tank, settings) never mix with the launch game's. See [DEPLOYMENT.md](DEPLOYMENT.md) for caching headers.

## Deployment

Publishing is manual and done in ChatGPT:

1. Merge the promotion PR (`main` → `beta`, or `beta` → `production`) once CI passes.
2. Note the build number: the version in that branch's `package.json` (e.g. `0.8.0-beta.3`) and the merge commit on that branch.
3. Tell ChatGPT the build number and which site (beta.cozydiver.com or cozydiver.com), and how to build it: `npm ci`, then `npm run build:beta` or `npm run build:production`, publishing `dist/`. It updates ChatGPT Sites.
4. Open the site and check that Settings shows that version.

Every ChatGPT Sites deployment is live at once, so check a build locally first (`npm run build:beta && npx vite preview`).
