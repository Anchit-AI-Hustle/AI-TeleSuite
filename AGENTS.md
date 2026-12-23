<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Website creation (Taste)

When asked to create, design or redesign a website, landing page, storefront or app screen, start with `.claude/skills/website-creation/SKILL.md`. It finds real references through the `taste-engine` MCP server (in `.mcp.json`), then builds with `taste-search`, `taste-director` or `brand-adherence`.

- This repo's own design system, brand and rules win over any reference. Never copy a reference's name, words, logo or images.
- Use Taste searches only (1 credit each). Ask before any extraction (20 credits) or brand check (10 to 30).
- If `taste-engine` is not connected, say so and continue with this repo's design rules.
- Open the finished page at 390, 820 and 1440 px and fix anything cut off or overlapping before calling it done.
