---
name: TenantThread Crisis Display
description: Forensic dashboard reconstructing a multi-agent corporate crisis (VAST Challenge MC1)
colors:
  ink: "#0f172a"
  ground: "#f1f5f9"
  panel: "#ffffff"
  border: "#e2e8f0"
  muted: "#64748b"
  muted-soft: "#94a3b8"
  channel-comms-huddle: "#475569"
  channel-one-on-one: "#0891b2"
  channel-side-huddle: "#7c3aed"
  channel-official-post: "#f59e0b"
  channel-personal-post: "#ea580c"
  channel-anonymous-leak: "#dc2626"
  topic-leak: "#e41a1c"
  agent-blue: "#2563eb"
  agent-red: "#dc2626"
  agent-green: "#16a34a"
  agent-violet: "#9333ea"
  agent-orange: "#ea580c"
  agent-cyan: "#0891b2"
  agent-indigo: "#4f46e5"
  agent-rose: "#be123c"
  agent-unknown: "#6b7280"
typography:
  headline:
    fontFamily: "Avenir Next, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "normal"
  title:
    fontFamily: "Avenir Next, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "normal"
  body:
    fontFamily: "Avenir Next, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "normal"
  label:
    fontFamily: "Avenir Next, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 500
    lineHeight: 1.3
    letterSpacing: "normal"
rounded:
  sm: "6px"
  md: "8px"
  lg: "10px"
  pill: "26px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.panel}"
    rounded: "{rounded.lg}"
    height: "32px"
    padding: "0 10px"
    typography: "{typography.label}"
  button-outline:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    height: "32px"
    padding: "0 10px"
    typography: "{typography.label}"
  button-ghost:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.muted}"
    rounded: "{rounded.lg}"
    height: "32px"
    padding: "0 10px"
    typography: "{typography.label}"
  tab-active:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.panel}"
    rounded: "{rounded.sm}"
    padding: "2px 8px"
    typography: "{typography.label}"
  tab-inactive:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.muted}"
    rounded: "{rounded.sm}"
    padding: "2px 8px"
    typography: "{typography.label}"
  badge:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.panel}"
    rounded: "{rounded.pill}"
    height: "20px"
    padding: "2px 8px"
    typography: "{typography.label}"
  panel:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "8px"
---

# Design System: TenantThread Crisis Display

## 1. Overview

**Creative North Star: "The Investigation Board"**

This is a wall of evidence, not a business intelligence report. Everything is pinned to a neutral slate ground, labeled plainly, and cross-referenced so a reader can follow any thread — who said what, on which channel, in which round — back to the message that proves it. The surface is dense by design: coordinated panels share one selection state, so the whole board reacts as a single unfolding investigation rather than a set of disconnected charts. It reconstructs the "TenantThread" merger-leak crisis in motion; the reader is inside the timeline, not above it.

The system is deliberately monochrome at rest. The neutral slate shell (grounds, panels, borders, ink) carries structure and hierarchy, and does no signifying of its own. Every saturated color in the interface is spent on meaning: a channel, an agent, a topic, and — reserved, unmistakable — the leak. This is what keeps a screen full of data legible instead of loud. Color is testimony; if it isn't testifying, it's gray.

It explicitly rejects the four things a forensic surface must never become: a **generic BI dashboard** (rows of identical KPI cards, gauge widgets, Tableau defaults); **rainbow chart soup** (every series a different bright hue with no discipline); **slide-deck viz** (oversized titles and empty padding parading one chart per screen); and a **sci-fi / HUD theme** (neon-on-black, glowing gridlines, faux-futuristic spectacle). Because judges weigh craft alongside analysis, the polish here is evidentiary — a legible, considered board is itself a claim that the underlying work is sound.

**Key Characteristics:**
- Neutral slate shell; saturated color reserved strictly for meaning
- Dense, coordinated multi-panel layout driven by one shared selection state
- Flat by default — depth from borders and tonal surfaces, not shadows
- Small, precise type in a single family (Avenir Next) across four weights
- Red is never decorative; it belongs to the leak

## 2. Colors

A monochrome slate foundation carrying disciplined, meaning-bearing signal color across three categorical systems (channels, agents, topics).

### Primary
- **Slate Ink** (#0f172a): The primary text color and the "active" fill — headings, body copy, and the selected state of tabs and primary buttons. It is the darkest voice on the board and reads as authority.

### Secondary
The **Channel palette** — a fixed, semantic set. Each communication channel owns one hue everywhere it appears (dots, swimlanes, legends), so a color always means the same channel.
- **Huddle Slate** (#475569): `comms_huddle` — the main internal huddle.
- **One-on-One Cyan** (#0891b2): `one_on_one_chat` — private 1-on-1 exchange.
- **Side-Huddle Violet** (#7c3aed): `side_huddle` — the breakaway side channel.
- **Official Amber** (#f59e0b): `official_post` — the official FleX account.
- **Personal Orange** (#ea580c): `personal_post` — a personal FleX post.
- **Anonymous Leak Red** (#dc2626): `anonymous_post` — the anonymous leak vector. Red by intent, so the leak channel always pops.

### Tertiary
The **Agent palette** — an eight-hue categorical set assigned by index to agent series, chosen because the viz needs more distinct hues than a 5-step chart ramp provides: Agent Blue (#2563eb), Agent Red (#dc2626), Agent Green (#16a34a), Agent Violet (#9333ea), Agent Orange (#ea580c), Agent Cyan (#0891b2), Agent Indigo (#4f46e5), Agent Rose (#be123c). Unknown agents fall back to **Neutral Gray** (#6b7280).

The **Topic palette** is ColorBrewer Set1 with red and yellow removed (#377eb8, #4daf4a, #984ea3, #ff7f00, #a65628, #f781bf, #999999) — red is withheld so it can be reserved, and yellow is unreadable on white.
- **Leak Topic Red** (#e41a1c): reserved categorical color for the merger/leak topic (keywords: merger, release, press). It is the one topic hue that never rotates.

### Neutral
- **Ground Slate** (#f1f5f9): the board's background; the wall everything pins to.
- **Panel White** (#ffffff): the surface of every data panel and card.
- **Border Slate** (#e2e8f0): 1px dividers and panel outlines — the primary depth cue.
- **Muted Slate** (#64748b): secondary and label text, inactive tab labels.
- **Soft Slate** (#94a3b8): the faintest tier — internal-channel dots, de-emphasized marks.

### Named Rules
**The Reserved Red Rule.** Red is testimony, never decoration. It belongs to the leak — the anonymous channel (#dc2626) and the merger/leak topic (#e41a1c). Never use red for a generic accent, a hover, or an unrelated series.

**The Gray-By-Default Rule.** The neutral shell signifies nothing on its own. If an element is not encoding a channel, an agent, or a topic, it is slate. Saturated color earns its place by carrying data.

## 3. Typography

**Display / Body / Label Font:** Avenir Next (self-hosted `.woff`, with `ui-sans-serif, system-ui, sans-serif` fallback), in four weights — Regular 400, Medium 500, DemiBold 600, Bold 700.

**Character:** One humanist-geometric sans doing all the work, differentiated by weight and size rather than by pairing. Avenir Next's even, open forms stay legible at the small sizes this dashboard depends on, and the single-family discipline reinforces the instrument-like calm — nothing shouts, hierarchy comes from weight.

### Hierarchy
- **Headline** (600, 0.875rem/14px, ~1.2): The app title and top-bar identity ("TenantThread · crisis escalation"). The largest type on the board — and it is deliberately small.
- **Title** (600, 0.8125rem/13px, ~1.3): Panel and section headings inside the grid.
- **Body** (400, 0.75rem/12px, ~1.45): Message text, evidence copy, values. Cap prose measures at ~65–75ch where any long-form text appears.
- **Label** (500, 0.6875rem/11px, ~1.3): Controls, tabs, legends, axis ticks, badges. Lowercase — labels read as quiet annotations, not headings.

### Named Rules
**The Small-and-Sharp Rule.** This is a dense analytical surface; type is small on purpose. Never inflate headings to slide-deck scale (no clamp maxes reaching for hero sizes). The largest voice is 14px. Hierarchy is carried by weight and position, not by size jumps.

**The One-Family Rule.** Avenir Next is the only typeface. Do not introduce a second family for "contrast" — differentiate with the four weights already loaded.

## 4. Elevation

Flat by default. Depth is conveyed through 1px slate borders (#e2e8f0) and a two-tier tonal system — a slate-100 ground (#f1f5f9) with white panels (#ffffff) floating on it — not through shadows. This is the correct register for an investigation board: everything sits in the same plane, pinned and legible, with no drop shadows dramatizing the data.

### Shadow Vocabulary
Reserved for transient, floating UI only — dropdown menus, tooltips, popovers that must visibly detach from the plane. Data panels and cards never carry a resting shadow.

### Named Rules
**The Flat-Plane Rule.** Panels are flat at rest. A shadow appears only when an element genuinely leaves the plane (an open menu, a hovering tooltip). If a panel has a resting drop shadow, it's wrong — restore the border and the tonal contrast instead.

## 5. Components

### Buttons
- **Shape:** Gently rounded (`rounded-lg`, 10px), 32px tall (`h-8`), Label type (11px, weight 500).
- **Primary:** Slate ink fill (#0f172a) with white text — the committed/active action.
- **Outline:** White panel background with a slate border; ink text. Hover fills to muted ground. The default control on a busy board.
- **Ghost:** Transparent until hover, then a muted-ground fill. For low-emphasis actions that must recede.
- **Hover / Focus:** `transition-all`; a focus-visible ring at 3px; `active:translate-y-px` gives a small, precise press. No scale bounces, no glow.

### Tabs / View Toggle
- **Style:** A bordered inline segmented control. The active segment is a solid ink fill (#0f172a) with white text (`rounded-sm`, 6px); inactive segments are muted-slate labels that pick up a faint ground fill on hover.
- **Labels:** lowercase (dashboard / events / graph / sankey / volume) — quiet, annotation-like.

### Chips / Badges
- **Style:** Pill-shaped (`rounded-4xl`, 26px), 20px tall, Label type. Variants map to the button color roles (primary ink, secondary slate, outline, ghost, destructive-as-tint).
- **State:** Used for counts and channel/topic tags; the tag inherits its channel or topic hue where it identifies one.

### Cards / Panels
- **Corner Style:** `rounded-lg` (10px).
- **Background:** Panel white (#ffffff) on the slate ground.
- **Shadow Strategy:** None at rest — see Elevation. Structure comes from the border.
- **Border:** 1px slate (#e2e8f0).
- **Internal Padding:** Tight (`p-2`, 8px) — the grid is dense; panels earn their space with data, not padding.

### Inputs / Fields
- **Style:** Uses `@tailwindcss/forms` defaults over the token set — white field, slate border, `rounded-lg`.
- **Focus:** Border shifts to the ring color with a 3px focus-visible ring. No glow.

### Navigation
- **Style:** A single 40px top bar (border, white) holding the channel menu, the app title, and the view toggle. There is no sidebar chrome — the board is the interface. Selection state, not navigation, drives the experience.

### Signature Component — Coordinated Viz Panels
The distinctive pattern: a `d3`-rendered panel grid (topic river, swimlanes, Sankey, heatmaps, agent graph, event timeline) bound to one shared selection — a selected round, channel, message, or keyword propagates across every panel at once. Charts are the content; they inherit the channel/agent/topic palettes above so color reads consistently from panel to panel.

## 6. Do's and Don'ts

### Do:
- **Do** keep the shell slate and monochrome; spend saturated color only on channels, agents, topics, and the leak.
- **Do** reserve red for the leak — the anonymous channel (#dc2626) and the merger/leak topic (#e41a1c) — and nothing else.
- **Do** keep type small and weight-driven; the largest voice is 14px headline.
- **Do** convey depth with 1px slate borders (#e2e8f0) and the ground/panel tonal split, not shadows.
- **Do** keep every channel and agent on its assigned hue across all panels, so a color always means the same thing.
- **Do** make every visual claim traceable — a reader should always be able to reach the underlying message.

### Don't:
- **Don't** build a **generic BI dashboard** — no rows of identical KPI cards, no gauge widgets, no Tableau/PowerBI defaults.
- **Don't** make **rainbow chart soup** — no bright hue per series for its own sake; color without meaning is prohibited.
- **Don't** ship **slide-deck viz** — no oversized titles, no empty padding, no one-chart-per-screen. This is a working surface.
- **Don't** apply a **sci-fi / HUD theme** — no neon-on-black, no glowing gridlines, no faux-futuristic chrome.
- **Don't** give data panels a resting drop shadow; if it isn't a floating overlay, it's flat.
- **Don't** introduce a second typeface — Avenir Next in four weights is the whole system.
- **Don't** use `border-left`/`border-right` greater than 1px as a colored accent stripe on panels or list items.
