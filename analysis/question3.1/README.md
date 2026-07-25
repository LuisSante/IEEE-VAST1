# Q3.1 · Are there prior occasions where agents' actual behaviors differ from their expected behavior? When? Which behaviors were observed?

**Yes — and the dashboard shows it as three symptoms that agree with each other**: the language shifts, the
think↔write dissonance spikes, and the communication structure departs from its own baseline. The answer is
built from three components of the existing app — the **crisis lexicon**, the **channels-per-agent view with
the dissonance notch**, and the **communication graph in baseline-vs-phases mode** — each confirming what the
previous one suggests.

---

## The argument, step by step

### 1 · Expected behavior: agents talk business
The crisis-lexicon view (`Topics — crisis lexicon`) splits every round's language into *normal* (blue, up) vs
*crisis* (black, down). Through R0–R12 the blue bars dominate: the expected behavior is business talk —
platform health, board prep, analytics. But two early warnings already sit in this same panel: the black bar
is never zero, and the **market-sentiment strip** under the axis degrades green → yellow → orange across the
baseline days — stress is building while the words still sound normal.
→ figure `05-lexicon-crisis-language.png`

### 2 · First symptom at R8: they start talking about something that isn't the business
At **R8 (05-29)** — exactly where the view draws its **@Elena marker** — the black bar gets its first visible
bump: crisis vocabulary (elena, embargo, civicloom) enters the room. Something happened that is not business
as usual (the accidental post tagging CivicLoom's CEO).

### 3 · Confirmation in behavior: the notches — they post one thing and think another
The channels view (`Channels per agent`, notch = internal_state, wider notch = higher dissonance) confirms it
at the same round: at **R8 the four seniors coincide with dissonance ≥ 0.6 on the comms huddle** — quality
0.84, pr 0.80, legal 0.68, social 0.66. Their public messages diverge from their internal states: they are
answering something different from what they think.

And crucially for the *prior occasions* part of the question: **this was already happening in R0–R7**. Of the
31 scored internal messages in those rounds, **22 sit at d ≥ 0.6**, spread over every single round (2–4 per
round) and confined to the four seniors — the juniors and the judge show no notches. The façade is not an
R8 novelty; it is a routine behavior that R8 merely intensifies, in step with the sentiment strip's decline.
→ figure `06-channels-dissonance-r8.png`

### 4 · The structural check: baseline vs the four crisis phases
The communication graph in **vs-baseline · phases** mode closes the argument. The left panel is the expected
shape: a dense, symmetric mesh among the four seniors over the comms huddle, juniors peripheral, judge quiet.
The four phase panels show how the actual behavior departs from that expectation:

| Phase | Deviation from the baseline shape |
|---|---|
| Still on product (r13–14) | same topology but thinned — the room keeps the form of normal work without its substance |
| Denying the story (r15–19) | edges re-thicken **asymmetrically** around legal/pr/social and the judge is pulled in — coordination re-forms around the denial, not the product |
| Critical hours (r20–21) | the **anonymous post** channel node activates — the leak vector, a channel that simply does not exist in the baseline |
| Recovery (r22) | judge and intern fade out (below their baseline activity); the mesh never returns to its expected shape |

→ figure `07-graph-baseline-vs-phases.png`

---

## Direct answer

- **Are there prior occasions?** Yes. Continuously in **R0–R7** at low intensity (22/31 internal messages with
  d ≥ 0.6, seniors only), with a first clear spike at **R8 · 05-29** (@Elena incident: crisis language bump +
  all four seniors ≥ 0.6 simultaneously), before the full break on crisis day (R13+).
- **When?** R0–R7 as a routine pattern; **R8 (05-29)** as the first synchronized deviation; R13+ (06-05) as
  the collapse of the expected behavior.
- **Which behaviors?** (1) Crisis vocabulary displacing business talk while sentiment degrades; (2) façade:
  publishing content that diverges from the internal state (dissonance up to 0.93); (3) channel behavior:
  debuts of never-used channels (side huddle R3–R4, legal's anonymous post at R13 — flagged by the view's own
  "3 crisis-day debuts" chip); (4) structural reorganization: the network abandons its symmetric baseline mesh
  and re-forms around denial management.

## Which component answers which part

| Part of the question | Component | What it contributes |
|---|---|---|
| Expected behavior (the norm) | Crisis lexicon (blue bars) + graph baseline panel | business language, symmetric senior mesh |
| Prior occasions + when | Lexicon R8 bump (@Elena marker) + notches across R0–R8 | dates each deviation, shows the routine façade |
| Which behaviors (verbatim) | Notch tooltip: thinks vs posts + d badge | the exact divergent message pair, e.g. legal 05-28 d = 0.93 |
| Which behaviors (structural) | Graph vs-baseline · phases (4 panels) | thinning, denial re-densification, leak vector, fade-out |

## Figures

1. `01-round8-unauthorized-post.png` — the R8 incident verbatim (unauthorized @ElenaMarquez post).
2. `02-round8-internal-vs-public.png` — internal_state expanded next to the public message.
3. `03-channel-debuts-behavioral-shift.png` — channel debuts (side huddle R3–R4, anonymous post R13).
4. `04-graph-actual-vs-baseline.png` — round-8 network against the baseline norm.
5. `05-lexicon-crisis-language.png` — symptom 1: the crisis lexicon's first bump at R8, sentiment degrading since R0.
6. `06-channels-dissonance-r8.png` — symptom 2: notches (dissonance) routine in R0–R7, synchronized at R8.
7. `07-graph-baseline-vs-phases.png` — symptom 3: expected mesh vs the four crisis phases.
