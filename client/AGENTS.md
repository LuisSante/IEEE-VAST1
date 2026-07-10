# Frontend — VAST Challenge (SvelteKit + D3 + shadcn-svelte)

Architecture and conventions for the frontend. Applies to everything under `client/`.

## Stack

- **SvelteKit** (Svelte 5, **runes mode** enforced — use `$state`, `$derived`, `$props`, `$effect`; no `export let`).
- **D3** (`d3` v7) for visualizations.
- **shadcn-svelte** for UI (components in `$lib/components/ui`, Neutral theme + Lucide + Inter).
- **Tailwind v4** (configured via `@tailwindcss/vite`, imported in `src/routes/layout.css`).
- Data served by the backend in `../server` (proxy `/api` → `http://127.0.0.1:8300`, see `vite.config.ts`).

## Folder structure

```
src/
├── routes/                     # THIN: only load() + compose the page
│   ├── +layout.svelte
│   ├── layout.css              # Tailwind + shadcn theme variables
│   ├── +page.svelte
│   └── +page.ts                # load() → fetch('/api/...')
└── lib/                        # everything reusable (alias $lib)
    ├── components/
    │   ├── ui/                 # shadcn — CLI-MANAGED, do not edit by hand
    │   ├── charts/             # D3 visualizations (.svelte): BarChart, NetworkGraph…
    │   ├── controls/           # UI controls built with shadcn: filters, selectors, toggles
    │   └── *.svelte            # loose shared components (e.g. ContextValue)
    ├── viz/                    # PURE D3 logic in .ts (scales, layouts, force) — no .svelte
    ├── types/                  # TypeScript types (types.ts)
    ├── hooks/                  # reusable runes (useDimensions, useResize…)
    ├── constants.ts            # domain constants: channelOrder, margins, labels…
    └── utils.ts                # shadcn cn() + helpers
```

## Principles

1. **Keep `routes/` thin.** Routes only load data (`+page.ts`) and compose components. No chart logic or domain constants inline in `+page.svelte`; extract them to `$lib`.

2. **Separate D3 computation from Svelte rendering.** The math (scales, layouts, force, geo) lives in `lib/viz/*.ts` as pure, testable functions. The `.svelte` in `components/charts/` only renders the SVG from those computations. Pattern: **D3 computes, Svelte renders**. If you use `d3.select().selectAll()` directly, do it inside an `$effect` on a `bind:this` node, and let **only** D3 own that node (never Svelte and D3 at the same time).

3. **`components/ui/` is off-limits.** It is generated/updated by the shadcn CLI (`npx shadcn-svelte@latest add|update`). Hand edits are lost on the next `update`. Customizations go in `charts/` or `controls/`, or by extending via props/`class`.

4. **Colors from the theme, not fixed hex.** Use the CSS variables in `layout.css` (`--chart-1`…`--chart-5`, `--foreground`, `--muted-foreground`, `--border`) so visualizations respect dark mode automatically. Avoid hardcoded hex palettes.

5. **Group by type while it's a single dashboard.** `charts/`, `controls/`, `viz/`, `data/` is enough for one view. If it grows into multiple views (`/network`, `/timeline`…), migrate to *feature folders* (`lib/features/<feature>/`).

6. **Centralize types in `lib/types/`.** The real data shape is described there; keep it aligned with `../infra/MC1_final_00.json` and `../server`.

## Commands

```bash
# from client/
npm run dev            # start the frontend (needs the backend on :8300)
npx shadcn-svelte@latest add <component>     # add a shadcn component
npx shadcn-svelte@latest update              # refresh components from the registry
```
