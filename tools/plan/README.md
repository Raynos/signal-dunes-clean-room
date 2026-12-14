# Updating the V2 board

From the main checkout, choose a committed build. Put its fresh checkout and report outside this tree. These commands assume the dependencies have previously been installed.

```sh
git worktree add --detach /tmp/dunes-board HEAD
(
  cd /tmp/dunes-board &&
  pnpm install --offline --ignore-scripts --frozen-lockfile &&
  pnpm exec vitest run --maxWorkers=2 --reporter=default --reporter=json --outputFile.json=/tmp/dunes-test-report.json &&
  pnpm build
)
node tools/plan/receipt.mjs /tmp/dunes-board /tmp/dunes-test-report.json
node tools/plan/check.mjs --write
node tools/plan/check.mjs
```

The receipt is an audit record. It checks the paths in the run against the Git inventory, the clean worktree and the passing case counts. Keep the report with its original test worktree when refreshing. The script cannot detect changes that were made during the run and then reverted. Build output and playthroughs are separate evidence.

Edit [outcomes.txt](outcomes.txt) when reviewing the evidence. Each heading has the order name and the references for its scope. Each row has six pipe-separated fields.

1. Permanent ID
2. State of the exact check, D for done, P for partial or O for open
3. Acceptance check
4. Relevant source path at the audited revision
5. Passing test file or a committed inspection record
6. Observed result or specific gap

Run both checker commands again after edits. A newer receipt alone never promotes a row. Check for regressions and downgrade rows whose evidence has stopped applying. Do not erase unresolved acceptance work to make a milestone close. Keep follow-up improvements to the same outcome on the focus list.

The initial scope uses the V2 plan and work orders at `1e68320`. The focus list comes from the request to work breadth first on another ten items on 14 December. Review scope changes in the diff against this first board.
