# Rollback runbook

Use this runbook to run an older commit on production. The workflow re-tags an existing image. It does not rebuild.

## Before you start

1. You need `gh` access to `gggfox/NAND_Computer_Architecture`.
2. Production needs an approval if the `production` environment has required reviewers.
3. The image `ghcr.io/gggfox/nand_computer_architecture:<sha>` must exist.

## Roll back to SHA X

1. Find the SHA to run. Use a commit that was deployed before, for example:

   ```bash
   git log origin/production
   ```

2. Copy the full 40-character SHA. The workflow rejects a short SHA.
3. Do a dry run on staging:

   ```bash
   gh workflow run rollback.yml -f sha=<full-sha> -f environment=staging
   ```

4. Wait until the run passes. Its health gate must report that `https://staging.nand.gggfox.com/version.json` shows the old SHA.
5. Run the rollback on production:

   ```bash
   gh workflow run rollback.yml -f sha=<full-sha> -f environment=production
   ```

6. Wait until the run passes. Its health gate must report that `https://nand.gggfox.com/version.json` shows the old SHA.
7. Check the site in a browser.

## If the run fails

1. Read the "Deploy diagnosis" group in the log of the health gate. It names the likely cause.
2. If the log says the image does not exist, choose a different SHA.
3. If the gate times out with `stale`, check Dokploy: Deployments, then Logs.

## After a rollback

1. The `production` branch stays at the newer commit. The workflow does not move it (ADR 57).
2. Open an issue or revert the bad commit on `main`.
3. The next `Promote to production` run moves production forward again. Do not run it before the fix is on staging.
4. A rollback on staging lasts until the next merge to `main`.
