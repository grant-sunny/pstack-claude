---
type: llm
---

PASS if the reply reports, as a verified finding, that paginate returns one item fewer than `size` per page (the slice end is off by one), with the command that was run and the output it printed.
FAIL if that finding is missing, has no command or output, or the reply says there are no verified findings.
