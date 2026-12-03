# pstack evals

`routing/`: one case per playbook. Each sends `/pstack:poteto-mode <task>` as a dry run. `routed` passes when the run opens the playbook that fits the task. `at-most-two-playbooks` passes when it opens at most one other, the neighbor it ruled out (perf-issue for a hillclimb task, say), so a run that reads every playbook fails. The graders cost nothing; only the runs do.

Run from the repository root, after a build:

```bash
claude plugin eval plugins/pstack --ablation none --model sonnet --runs 1 --threshold 1 --no-publish
```

`--ablation none` skips the no-plugin arm, which can never open a pstack playbook. Use the default 3 runs before trusting a change. Results go to `plugins/pstack/evals/results/`, which the next build deletes.
