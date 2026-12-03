# What can be changed on Upstash Box

Checked 2026-12-02 from the installed `@upstash/box` 0.8.1 docs and types, the Upstash connector (read-only) and public docs. No box ids here: the repo is public.

| On an existing box | Only when creating a box |
| :--- | :--- |
| Model, MCP servers (npm package or URL), skills (`owner/repo/skill-name`), network policy, labels, git identity, schedules, snapshots, pause, resume, fork, reset, commands, files, git | Size, runtime, browser, keep-alive, agent harness, environment variables, attached secret headers |
| Init command (keep-alive boxes), custom agent command (custom-agent boxes) | |

- Agent runs need your own provider key; Upstash does not bill model use.
- DeepSeek and xAI are not built-in direct providers. The SDK lists some of their models only through OpenRouter or Vercel. OpenCode or a custom agent with our own keys would be the in-box routes; neither is verified.
- Environment variables are readable by all code in the box. Attached headers keep a secret outside the container.
- **Development box:** Node 25.9, Bun, Python 3.11, browser; Claude Code, Codex and OpenCode installed; one MCP server (`chrome-devtools`); no Box registry skills; Claude has account-synced skills and the official plugin marketplace; no model key env vars; no AWS CLI or cfn-lint.
- **Learner lab box:** Python; no MCP servers or skills.
- Box pricing (public page): small $0.10 per active CPU hour; free tier 5 CPU hours a month.
