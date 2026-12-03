# pstack evals

`routing/`: one case per playbook. Each sends `/pstack:poteto-mode <task>` as a dry run. `routed` passes when the run opens the playbook that fits the task. `at-most-two-playbooks` passes when it opens at most one other, the neighbor it ruled out (perf-issue for a hillclimb task, say), so a run that reads every playbook fails. The graders cost nothing; only the runs do.

Run from the repository root, after a build:

```bash
claude plugin eval plugins/pstack --ablation none --model sonnet --runs 1 --threshold 1 --no-publish
```

`--ablation none` skips the no-plugin arm, which can never open a pstack playbook. Use the default 3 runs before trusting a change. Results go to `plugins/pstack/evals/results/`, which the next build deletes.

`workflows/`: arena, swarm, and interrogate on small scaffolded git repositories. Each case appends a `pstack-models.md` rule (cheap haiku and sonnet seats) to the system prompt, since eval runs load no user rules, and grades the spawns: the configured models and efforts, worktree isolation for arena runners and interrogate adversaries, remote isolation for swarm workers, a read-only `pstack:reader` judge off the parent's model, plus what landed and what was reported. They spawn real subagents and need a shell:

```bash
claude plugin eval plugins/pstack --tag workflow --ablation none --model sonnet --runs 1 --scaffold --allow-tools Bash Write Edit --threshold 1 -j 3 --no-publish
```

On macOS the run's shell sandbox can break Apple's `/usr/bin/git` shim (it writes outside the sandbox), so a run may see git fail. Linux CI runs are not affected.
