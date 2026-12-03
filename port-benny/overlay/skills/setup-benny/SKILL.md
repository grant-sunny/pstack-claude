---
name: setup-benny
description: Install Benny in a repository and set up its triage and repro automations, or change its Slack, tracker, repository, routing, control, model, or budget settings.
disable-model-invocation: true
---

# Set up Benny

The Benny pack is the directory `${CLAUDE_PLUGIN_ROOT}/pack`. Read `${CLAUDE_PLUGIN_ROOT}/pack/FOR_AGENTS.md` and follow its "for the agent" section, with that directory as the source pack.

The pack's own `SKILL.md` files are instructions that the automations read by path. They are not slash skills, and this plugin does not register them.
