---
description: "Route a first-time Windows installation through MAESTRO's canonical installation runbook."
name: "MAESTRO Fresh Install"
argument-hint: "Packaged partner installation or developer source installation"
agent: "agent"
---

# MAESTRO Windows installation entrypoint

This is a thin task entrypoint, not a second installation procedure.

1. Read [AGENTS.md](../../AGENTS.md), then the [installation guide](../../docs/user/installation.md) and [Windows first-run guide](../../docs/user/windows-first-run.md).
2. Establish whether the user has an exact maintainer-supplied packaged candidate or a trusted development source copy. Do not infer a repository remote, installer URL, checksum, architecture or readiness.
3. For a partner, use the packaged per-user setup and [partner guide](../../docs/user/partner-expert-guide.md). For source development, use the shared installer entrypoint documented in the installation guide. The legacy source bootstrap and graphical setup have different elevation behavior.
4. Follow that runbook's prerequisites, configuration preservation, status files and recovery procedure. Keep keys out of prompts, logs and visible output. Do not duplicate Node/Ollama/model installation or change providers without the user's request.
5. Verify the actual instance and provider with `/api/health`; an HTTP 200 page proves reachability, not teaching quality. Current candidate scope and acceptance are recorded only in [current work](../../docs/development/current-work.md).
6. Report the installed location, launch/stop method, observed setup outcome and unresolved blocker. Do not report tutoring acceptance unless the corresponding lesson evidence exists.

Do not delete similarly named folders, kill shared Ollama, or treat the legitimate installed `Programs/Maestro` directory as a stray source checkout. Use the [workspace map](../../docs/developer/README.md#workspace-hygiene).
