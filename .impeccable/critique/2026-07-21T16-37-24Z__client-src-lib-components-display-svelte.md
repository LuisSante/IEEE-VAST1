---
target: dashboard
total_score: 23
p0_count: 1
p1_count: 2
timestamp: 2026-07-21T16-37-24Z
slug: client-src-lib-components-display-svelte
---
Method: dual-agent (A: design-review · B: detector + deterministic evidence)
Target: main dashboard — `client/src/lib/components/Display.svelte` (route `/`)

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 3 | Selection state propagates well; graph/sankey/events don't rasterize (capture artifact — **not** a runtime sim; detector confirms zero continuous motion), but there's no explicit loading/empty-vs-error distinction. |
| 2 | Match System / Real World | 2 | Raw ids leak: `comms_huddle`, `official_post` shown verbatim despite `CHANNEL_LABELS` existing unused. |
| 3 | User Control and Freedom | 3 | Round select + river/heatmap click all set round; no "clear selection / reset filters". |
| 4 | Consistency and Standards | 1 | Panels numbered 3·5·4 out of visual order; two micro-toggle sizes (10px vs 11px); stray Spanish string "Sin contexto para este round." |
| 5 | Error Prevention | 3 | Read-only surface; empty states exist. Little to get wrong. |
| 6 | Recognition Rather Than Recall | 2 | No on-screen legend for 21 in-use hues; heatmap red-vs-blue has no key that red = leak topic. |
| 7 | Flexibility and Efficiency | 3 | Strong power features (keyword→message painting, coordinated selection); no keyboard nav across 201 buttons. |
| 8 | Aesthetic and Minimalist Design | 3 | Genuinely restrained palette/type; every panel repeats eyebrow + number + toggle chrome the doctrine says to strip. |
| 9 | Error Recovery | 2 | `{#if data.topics}` silently renders blank on missing data rather than a recoverable message. |
| 10 | Help and Documentation | 1 | Zero onboarding/legend/tour for a 9-panel, 201-button screen — worst gap for a 60s judging pass. |
| **Total** | | **23/40** | **Acceptable (20–27): significant improvements needed** |

## Anti-Patterns Verdict

**LLM assessment (Assessment A):** Not slop — the shell is authentically hand-authored (real monochrome slate, coordinated selection, small type, semantic palettes; reads closer to Observable than Tableau). But it fails its *own* freshly-written DESIGN.md in two conspicuous ways: (1) every panel `<h2>` is the **banned tracked-uppercase eyebrow** (`text-xs tracking-wide uppercase text-slate-500`), promoted to be the title itself; (2) every panel carries the **banned numbered scaffolding** ("1 ·", "2 ·", "3 ·", "5 ·", "4 ·") — and the numbers are **out of visual order** (bottom row renders 3, 5, 4 left-to-right). Nearest anti-reference risk is **generic BI dashboard**: nine bordered white rectangles each with an eyebrow + corner toggle is structurally a KPI-card grid; the *content* (real D3) rescues it, the *frame* is BI-generic.

**Deterministic scan (Assessment B):** Detector ran clean on all Svelte targets (parsed fine). 43 advisory findings, no blocking anti-patterns: 38 `design-system-font-size` (9–10px), 4 `design-system-color`, 1 `design-system-radius`. Most font-size hits are legitimate sub-12px SVG chart-label chrome (axis ticks, node/cell labels) — flagged as likely false positives. Off-palette colors: `#3b82f6` (ChannelDumbbell), `#22c55e`/`#eab308` (LexiconBars) — likely intentional data-encoding hues. **Deterministic facts:** `uppercase`×8 and `tracking-wide`×8 in Display.svelte (the eyebrow headers); `text-slate-400` metadata at ~2.6:1 contrast; **0 files** respect `prefers-reduced-motion` across all of `client/src`; **12 native `<button>` toggles** with no `aria-pressed`, no `focus-visible`, no keyboard handler (active state visual-only); only shadcn primitives carry `focus-visible`. 17 hardcoded hex in constants.ts, 8 in topicColors.ts.

**Where they agree / diverge:** Both flag the density-without-anchor and the color/label discipline. B *refutes* A's "perpetual force simulation" (A was primed by the parent's hypothesis; B proves no `forceSimulation`/`tick`/`timer`/rAF exists) — the graph/events/sankey capture failures are a screenshot-tooling artifact, not a runtime motion/perf defect. B *substantiates* A's eyebrow/numbering finding with exact counts. No user-visible overlay was produced (raster capture of animated views timed out); evidence came from one clean dashboard screenshot + DOM/computed-style inspection + the CLI detector.

## Overall Impression

Real, disciplined viz work whose biggest problems are self-inflicted and cheap to fix. The color/selection engine delivers the "investigation board" thesis for real. But the board mislabels its own panels (3·5·4), ships the exact eyebrow+numbering patterns its DESIGN.md bans, and gives a skim-reading judge no entry point, no legend, and no closing verdict. Single biggest opportunity: make the first 10 seconds legible (anchor + legend + framing line) and fix the numbering — that's where showpiece credibility is won or lost.

## What's Working

1. **Coordinated selection is the thesis, delivered.** One shared `selectedRoundIndex`/`selectedChannel`/`selectedKeyword`/`selectedMessageId` drives river, heatmaps, context, and evidence at once; keyword→message painting makes every claim traceable to a receipt. Few competition entries wire this end-to-end.
2. **Color discipline is enforced in code, not just prose.** `topicColors.ts` genuinely withholds red from the rotating palette and reserves `#e41a1c` for the leak; each channel has a fixed semantic hue. This is what keeps 9 panels legible instead of loud.
3. **Small-and-Sharp restraint holds under pressure.** No hero-title temptation; the 14px→11px ladder is respected throughout, giving the calm instrument-like register the brand wants.

## Priority Issues

**[P0] Panels violate two explicit DESIGN.md bans, and the numbering is internally inconsistent**
- Why it matters: The "presentation is argument" thesis undermines itself. A judge who reads "3 … 5 … 4" left-to-right concludes the board wasn't proofread — and if the labels are sloppy, the analysis looks suspect. It's also a self-audit failure (wrote the bans, shipped the pattern).
- Fix: Drop the leading numbers (or renumber to visual order). Replace the uniform tracked-uppercase eyebrow with plain DemiBold sentence-case titles per the doctrine's Title spec (13px/600, letter-spacing normal). Let weight carry hierarchy.
- Suggested command: /impeccable typeset

**[P1] No entry point, no legend, no onboarding for a 60-second judging pass**
- Why it matters: The primary user is a judge who reads fast and must be convinced in minutes. Nine equal panels + 21 hues + zero legend means the peak interaction (coordinated selection) is never discovered and the color system must be reverse-engineered.
- Fix: Add a persistent compact legend (channels + leak-red callout) and a one-line framing caption; consider a dismissible first-run coach-mark on the coordinated-selection peak.
- Suggested command: /impeccable onboard

**[P1] No closing verdict — the forensic case has no closing statement**
- Why it matters: Peak-end rule. The board shows the crisis but never concludes it; a judge leaves impressed by the mechanism but without a portable claim ("the leak broke at round N on the anonymous channel").
- Fix: Add one summary/verdict panel or end-state that states the finding crisply, anchored to the evidence the rest of the board supports.
- Suggested command: /impeccable shape

**[P2] Reserved-red doctrine broken by the orange leak-window highlight**
- Why it matters: The loudest doctrine claim is "red belongs to the leak" — yet the literal leak-window rows are highlighted orange (`border-orange-400 bg-orange-100 ring-orange-200`) with a resting `shadow-sm` (violates the Flat-Plane Rule too). Two rules broken in one class string, on the most narratively important rows.
- Fix: Recolor leak-window highlight to reserved leak red (tint within the 1px rule); drop `shadow-sm`. Keep orange for its assigned `personal_post` channel only.
- Suggested command: /impeccable colorize

**[P2] Raw database ids and a stray Spanish string surface to the user**
- Why it matters: "Labels that name things plainly" is the brand voice; raw `comms_huddle`/`official_post` snake_case and an untranslated "Sin contexto para este round." read as unfinished plumbing to an expert reviewer.
- Fix: Route all channel displays through the existing label map; translate the empty state to English.
- Suggested command: /impeccable clarify

## Persona Red Flags

**Judge (project-specific — skims for rigor in ~60s):** The "3 · … 5 · … 4 ·" bottom row is the single most damaging element — signals unproofread work on a board whose pitch is that polish proves rigor. No summary/verdict panel means no portable claim to carry away. No legend means the real color discipline's payoff is invisible to a skimmer.

**Alex (power user / analyst):** The 23-option round `<select>` is a poor primary scrubber; wants keyboard arrows/brush that don't exist across 201 buttons. Three independent per-panel toggles (river/lexicon, context/channels, aggregate/round/theme) with no "what am I comparing" memory. 

**Sam (a11y-dependent):** `text-slate-400` metadata at ~2.6:1 and 10–11px micro-toggles miss the stated "best-effort readability." Color-only encoding on heatmap cells/channel dots — reserved leak-red is invisible to a red-green CVD user with no secondary cue. 12 native button toggles expose no `aria-pressed` selected-state and no focus-visible ring; 201 buttons with no landmark/skip structure make screen-reader traversal punishing.

## Minor Observations

- `internal_state` uses `font-extrabold` — the only extra-bold in a 4-weight system (400/500/600/700); the weight isn't loaded, so it silently falls back (One-Family slip).
- `HIGHLIGHTED_TIMESTAMPS` is a hardcoded 2-entry Set — the leak window should derive from data, not a literal.
- The `graph` view renders with no panel header while every sibling view has one — an inconsistency.
- CLAUDE.md still claims "Neutral theme + Inter" and "colors from theme, not fixed hex" while reality is Avenir Next + fixed semantic hex. The code is right for this project; the doc is stale — fix the doc, not the code.
- 0 files respect `prefers-reduced-motion`; motion is minimal (CSS opacity/color transitions in 5 files), but the media-query guard is absent.

## Questions to Consider

- If the thesis is "put the reader inside the timeline," why is the primary time control a 23-item `<select>` rather than an always-visible scrubber/timeline rail?
- The board shows the crisis but never concludes it — what would a "closing argument" panel look like?
- Is the leak the *topic* or the *moment*? You reserved red for the topic, then marked the actual leak window orange — shouldn't the reserved color mark both?
- Nine panels, no anchor, small-on-purpose type: is "dense by design" doing the work, or is it an alibi for not deciding what matters most? Which single panel, enlarged, tells the story alone?
