# Finishing a version

The steps of closing a version, and of a deploy. Open it when the owner asks for a release, a deploy or a push of a version.

0. Call the Skill tool with "pre-release-audit". It includes step 1 below, and it is the only full audit of the version.
1. Run the tests (the full list with the latest numbers: `docs/TESTING.md`):
   ```
   scripts\ci\checks.ps1                    # the same set as CI and pre-push
   tests\staging.ps1 setup
   tests\staging.ps1 start
   tests\settings-api-test.ps1              # first, on a freshly set-up staging copy
   tests\staging-test.ps1
   tests\local-api-test.ps1                 # staging by default
   tests\oauth-test.ps1; tests\funnel-test.ps1; tests\http-test.ps1
   tests\shutdown-test.ps1                  # after the suites above (it stops and starts staging itself)
   tests\release-test.ps1                   # a deploy from a release copy, with nothing heavy running beside it
   tests\attack-test.ps1                    # the very last on staging: its key guessing locks sign-in by key there for 10 minutes
   tests\staging.ps1 stop                   # before the deploy
   tests\restart-check.ps1                  # the deploy itself: must show no new DM
   tests\public-test.ps1 -Base <url>        # no DM (asks for a name that is no owner); written for the tunnel URL, adapt it for Funnel
   tests\local-api-test.ps1 -Production     # only when no owner is editing in the app
   ```
2. Tag the version, update `docs/VERSIONS.md`, `docs/FEATURES.md`, `docs/GAPS.md` and `docs/HANDOFF.md`, and push once the owner says yes.
3. Update the status artifact in Thai from `docs/FEATURES.md` (https://claude.ai/artifact/7hGVPNLD8662nLwVw3K2vy, now "Coordinator Bot Audit v0.5").
4. When a rework finishes, build a **clickable code map** from `graphify-out/graph.json`. Every function can be opened, its callers and callees followed, and each node links to its source line. The owner can then audit any path themselves instead of trusting code written by AI.

## After the audit's fixes

- Rerun the suites once.
- A fix in security code (guard, auth, login) gets one focused verifier agent on its diff: v0.4.0's first guard rewrite had two bypasses that only a second look found.
- If quota runs out mid-audit, resume a workflow with `resumeFromRunId` in the same session; otherwise rerun only what is missing.
