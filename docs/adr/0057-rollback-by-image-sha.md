# 57. Roll back by re-tagging an image SHA

An operator rolls back with the `Roll back` workflow. The input is the full SHA of an older commit and the environment (`staging` or `production`).

The workflow does not rebuild. It checks that the image `:<sha>` exists in GHCR, tags it as `:<environment>`, pins Dokploy to the immutable `:<sha>` reference, and runs the health gate. The health gate must see the old SHA in `/version.json`, or the job fails ([ADR 51](0051-staging-and-production-deploys.md)).

## Decisions

- A separate workflow, not an input on `Promote to production`. Promote reads the staging commit and fast-forwards the `production` branch. Rollback takes any older SHA and does not touch a branch.
- The `staging` and `production` branches do not move back. A ruleset blocks force pushes, and a rollback must not need a ruleset change. The runbook says what that means.
- The default environment is `staging`, so a dry run is the easy path.

## Consequences

- After a rollback, the `production` branch is ahead of the running commit. The next `Promote to production` run moves the server forward again.
- `Deploy staging` still deploys each new `main` commit to staging. A rollback on staging lasts until the next merge.
- An image that was deleted from GHCR cannot be a rollback target.
