# Branches and releases

Cozy Diver has three long-lived branches. A change moves through them in order.

```
feature branch ──PR──▶ main ──PR──▶ beta ──PR──▶ production
                 (develop,     (public test,     (V1 launch,
                  test locally) cozydiver.com/beta) cozydiver.com)
```

| Branch       | Purpose                                                    | Built with                      | Goes live at         |
| ------------ | ---------------------------------------------------------- | ------------------------------- | -------------------- |
| `main`       | Development and local testing. Every feature lands here.   | `npm run build` / `npm run dev` | Nowhere (local only) |
| `beta`       | What public testers play. Promoted from `main` when ready. | `npm run build:beta`            | cozydiver.com/beta   |
| `production` | The V1 launch. Promoted from `beta` when it is good.       | `npm run build:production`      | cozydiver.com        |

## The flow

1. **Develop.** Work on a feature branch (e.g. `codex/<topic>`), open a PR into `main`, and merge it once CI passes and it has been tried locally (`npm run dev`, or `npm run build && npx vite preview`).
2. **Promote to beta.** When `main` is ready for public testing, open a PR from `main` into `beta`. CI runs on it; merge it to release a new beta. Give the beta build its own version, e.g. `COZY_VERSION=0.8.0-beta.2 npm run build:beta`.
3. **Promote to production.** When a beta is good, open a PR from `beta` into `production` and merge it to release.
4. **Fixes go the same way.** A fix for beta or production is made on a feature branch into `main` and promoted, so no branch ever has a change the one before it lacks. Only in an emergency, fix `production` directly, then bring the fix back into `beta` and `main` straight away.

Never commit directly to `beta` or `production`; they only receive promotion PRs.

## CI

`.github/workflows/ci.yml` runs `build`, `typecheck`, `lint` and `test` on every PR into, and push to, `main`, `beta` and `production`.

## Paths

`npm run build:beta` builds with base `/beta/`, so every asset, model and decoder URL is under `/beta/` (all of them follow `import.meta.env.BASE_URL`). `npm run build:production` builds for the site root. See [DEPLOYMENT.md](DEPLOYMENT.md) for caching headers.

## Known issue: beta and production share saved progress

`cozydiver.com/beta` and `cozydiver.com` are the **same origin**, so they share one `localStorage`. A player's sightings, tank and settings from the beta would appear in production, and a newer beta save format could confuse production. Before production launches, choose one:

- host the beta on its own origin (e.g. `beta.cozydiver.com`), which keeps saves apart with no code change; or
- give the beta build its own storage-key prefix.

## Deployment

Not set up yet: it depends on where cozydiver.com is hosted. The intended shape is one deploy per branch: a merge into `beta` publishes `build:beta` to `/beta`, and a merge into `production` publishes `build:production` to the root.
