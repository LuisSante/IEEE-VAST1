<script lang="ts">
	import type { VisualizationData, VisualizationMessage } from '$lib/types/types';
	import {
		buildChannelSwimlanes,
		buildSwimlaneScales,
		layoutSwimlaneDots,
		type PositionedDot
	} from '$lib/viz/channelSwimlanes';
	import {
		CHANNEL_ORDER,
		agentShortName,
		channelColor,
		channelLabel,
		isPublicChannel,
		roundTick
	} from '$lib/constants';
	import { topicColor } from '$lib/topicColors';

	let {
		data,
		selectedChannel = $bindable(null),
		selectedAgent = null,
		selectedRound = null,
		selectedIndex = 0,
		onSelect = undefined,
		onPick = undefined,
		hoveredTopic = null
	}: {
		data: VisualizationData;
		/** click a legend swatch to spotlight one channel (dim the rest). */
		selectedChannel?: string | null;
		/** agent pinned by clicking a dot — spotlight that exact dot. */
		selectedAgent?: string | null;
		/** round of the pinned dot (paired with selectedAgent + selectedChannel). */
		selectedRound?: number | null;
		/** globally selected round — shown as a draggable band, synced across panels. */
		selectedIndex?: number;
		/** drag/click the band (or press ←/→) → select a round across the dashboard. */
		onSelect?: (index: number) => void;
		/** click a dot → pin its (agent, round, channel) across the dashboard. */
		onPick?: (agent: string, round: number, channel: string) => void;
		/** topic highlighted by the global legend (dim other-topic cells). */
		hoveredTopic?: number | null;
	} = $props();

	const COLOR_PIN = '#0f172a';

	// Reserved-red discipline (DESIGN.md): red belongs ONLY to the leak — the
	// anonymous_post channel dots and the T4/leak topic tint. Timeline scaffolding
	// (the crisis divider, era labels) reads in ink/slate so a red mark on this
	// panel always means "the leak", never a boundary or annotation.
	const COLOR_DIVIDER = '#0f172a'; // ink — the baseline|crisis boundary (strong)

	let containerWidth = $state(0);
	let containerHeight = $state(0);
	let containerEl = $state<HTMLDivElement>();

	// click-to-open detail card for a dot (styled like the EventTimeline tooltip)
	let tip = $state<{ dot: PositionedDot; x: number; y: number } | null>(null);

	const model = $derived(buildChannelSwimlanes(data));
	const width = $derived(Math.max(containerWidth, 640));
	const height = $derived(Math.max(containerHeight, model.agents.length * 44 + 60));
	const scales = $derived(buildSwimlaneScales(model.agents, model.rounds, width, height));
	const dots = $derived(layoutSwimlaneDots(model.dots, scales, model.maxCount));

	// dominant-topic tint per (agent, round) — same as "Dominant topic · agent × round"
	const messageTopic = $derived<Record<string, number>>(data.topics?.message_topic ?? {});
	const topicTint = (t: number) => topicColor(t, data.topics?.keywords?.[t]);
	const topicMatrix = $derived.by(() =>
		model.agents.map((agent) =>
			data.rounds.map((round) => {
				const counts = new Map<number, number>();
				for (const m of round.messages) {
					if (m.agent_id !== agent || !m.message_id) continue;
					const t = messageTopic[m.message_id];
					if (t === undefined) continue;
					counts.set(t, (counts.get(t) ?? 0) + 1);
				}
				let best = -1;
				let max = 0;
				for (const [t, c] of counts) if (c > max) ((max = c), (best = t));
				return best;
			})
		)
	);

	// crisis day starts at the first breach-day round → red divider just before it
	const crisisStart = $derived(model.rounds.findIndex((r) => r.breachDay));
	const crisisX = $derived(
		crisisStart > 0
			? ((scales.x(crisisStart - 1) ?? 0) + scales.x.bandwidth() + (scales.x(crisisStart) ?? 0)) / 2
			: null
	);

	// round.index of the first breach-day round — a debut on/after it is a "novel"
	// channel (born during the crisis), drawn with a heavier ring (Proposal C).
	const crisisFromIndex = $derived(
		crisisStart >= 0
			? (model.rounds[crisisStart]?.index ?? Number.POSITIVE_INFINITY)
			: Number.POSITIVE_INFINITY
	);

	// gutter-label ink per tier: compliance (oversight) strongest, seniors mid, juniors faint
	const BAND_LABEL_COLOR = { compliance: '#0f172a', senior: '#334155', junior: '#94a3b8' } as const;

	// vertical span of each tier band → gutter label + the divider between bands
	const bandSpans = $derived(
		model.bands.map((b) => {
			const tops = b.agents.map((a) => scales.y(a) ?? 0);
			const top = Math.min(...tops);
			const bottom = Math.max(...tops) + scales.y.bandwidth();
			return { key: b.key, label: b.label, top, bottom, mid: (top + bottom) / 2 };
		})
	);

	function label(round: { timestamp: string; breachDay: boolean }): string {
		return round.breachDay ? `${round.timestamp.slice(11, 13)}h` : round.timestamp.slice(5, 10);
	}
	function isDim(channel: string): boolean {
		return selectedChannel !== null && selectedChannel !== channel;
	}
	function toggleChannel(channel: string): void {
		selectedChannel = selectedChannel === channel ? null : channel;
	}
	const hasPin = $derived(selectedAgent !== null);
	function isPinned(dot: { agent: string; roundIndex: number; channel: string }): boolean {
		return (
			selectedAgent === dot.agent &&
			selectedRound === dot.roundIndex &&
			selectedChannel === dot.channel
		);
	}
	// opacity for a dot: the pinned one pops; while a pin is active the rest fade,
	// otherwise fall back to the channel-legend spotlight (isDim).
	function dotOpacity(dot: { agent: string; roundIndex: number; channel: string }): number {
		if (isPinned(dot)) return 1;
		if (hasPin) return 0.12;
		return isDim(dot.channel) ? 0.12 : 1;
	}

	// ── drag-to-select a round (same interaction as the river / lexicon panels) ────
	let dragging = $state(false);
	let svgEl = $state<SVGSVGElement>();
	function roundAtX(clientX: number): number {
		if (!svgEl) return selectedIndex;
		const rect = svgEl.getBoundingClientRect();
		const localX = ((clientX - rect.left) / Math.max(1, rect.width)) * width - scales.margin.left;
		let best = 0;
		let bestD = Infinity;
		for (const round of model.rounds) {
			const cx = (scales.x(round.index) ?? 0) + scales.x.bandwidth() / 2;
			const d = Math.abs(cx - localX);
			if (d < bestD) ((bestD = d), (best = round.index));
		}
		return best;
	}
	function scrubStart(ev: PointerEvent): void {
		dragging = true;
		try {
			(ev.currentTarget as Element).setPointerCapture(ev.pointerId);
		} catch {
			/* non-capturable pointer */
		}
		onSelect?.(roundAtX(ev.clientX));
	}
	function scrubMove(ev: PointerEvent): void {
		if (dragging) onSelect?.(roundAtX(ev.clientX));
	}
	function scrubEnd(ev: PointerEvent): void {
		dragging = false;
		try {
			(ev.currentTarget as Element).releasePointerCapture(ev.pointerId);
		} catch {
			/* capture already released */
		}
	}
	function onKeyNav(ev: KeyboardEvent): void {
		if (ev.key === 'ArrowRight') {
			onSelect?.(Math.min(model.rounds.length - 1, selectedIndex + 1));
			ev.preventDefault();
		} else if (ev.key === 'ArrowLeft') {
			onSelect?.(Math.max(0, selectedIndex - 1));
			ev.preventDefault();
		}
	}

	// ── notch: internal_state + think↔write dissonance ────────────────────────────
	// "What's published is missing a piece": a dot whose messages carry an
	// internal_state gets a wedge cut out of its fill, always pointing up-right.
	// Presence = a thin nick; the wedge opens with the worst semantic dissonance
	// in the cell — the more the agent held back, the bigger the missing piece.
	// Hue-free on purpose: red stays the leak's (DESIGN.md).
	const NOTCH_D0 = 0.45; // wedge starts opening here (≈ p25 of scored messages)
	const NOTCH_D1 = 0.9; // ...and is fully open here (≈ max observed 0.93)
	function notchPath(dot: PositionedDot): string {
		const d = dot.maxD;
		const t = d == null ? 0 : Math.min(1, Math.max(0, (d - NOTCH_D0) / (NOTCH_D1 - NOTCH_D0)));
		const half = ((20 + 35 * t) * Math.PI) / 180; // half-angle: 20° → 55°
		const base = -Math.PI / 4; // wedge bisector points up-right
		const x1 = dot.cx + dot.r * Math.cos(base + half);
		const y1 = dot.cy + dot.r * Math.sin(base + half);
		const x2 = dot.cx + dot.r * Math.cos(base - half);
		const y2 = dot.cy + dot.r * Math.sin(base - half);
		return `M ${dot.cx} ${dot.cy} L ${x1} ${y1} A ${dot.r} ${dot.r} 0 0 0 ${x2} ${y2} Z`;
	}

	// ── hover tooltip (styled + positioned like the EventTimeline tooltip) ─────────
	// the messages behind the hovered dot: one agent, one round, one channel.
	const tipRound = $derived(
		tip ? (model.rounds.find((r) => r.index === tip!.dot.roundIndex) ?? null) : null
	);
	const tipMessages = $derived.by<VisualizationMessage[]>(() => {
		if (!tip) return [];
		const round = data.rounds.find((r) => r.index === tip!.dot.roundIndex);
		if (!round) return [];
		return round.messages.filter(
			(m) => m.agent_id === tip!.dot.agent && m.channel === tip!.dot.channel
		);
	});
	const tipRecipients = $derived.by<string[]>(() => {
		const s = new Set<string>();
		for (const m of tipMessages) for (const r of m.recipients ?? []) if (r) s.add(r);
		return [...s];
	});
	const recipLabel = (r: string): string => (r === 'ALL' ? 'everyone' : r.replace(/_/g, ' '));

	// think↔write pairs behind the hovered dot: internal_state text + its dissonance,
	// worst first (the tooltip explains what the notch encodes).
	const internalText = (m: VisualizationMessage): string =>
		m.internal_state
			? Object.values(m.internal_state).filter(Boolean).join(' ')
			: '';
	const tipPairs = $derived(
		tipMessages
			.filter((m) => m.internal_state != null)
			.map((m) => ({ m, internal: internalText(m), d: m.dissonance }))
			.sort((a, b) => (b.d ?? -1) - (a.d ?? -1))
	);
	const tipMaxD = $derived(tipPairs.length ? tipPairs[0].d : null);
	// numeric badge turns ink once the divergence is meaningful
	const dBadge = (d: number | null): string =>
		d != null && d >= 0.6 ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-500';
	function tipTimeLabel(): string {
		if (!tipRound) return '';
		const ts = tipRound.timestamp || '';
		return tipRound.breachDay ? `${ts.slice(11, 16)} · ${ts.slice(5, 10)}` : ts.slice(0, 10);
	}
	// follow the cursor like the EventTimeline tooltip; final placement is clamped below.
	function showTip(ev: MouseEvent, dot: PositionedDot): void {
		if (!containerEl) return;
		const r = containerEl.getBoundingClientRect();
		tip = { dot, x: ev.clientX - r.left, y: ev.clientY - r.top };
	}
	// click still pins the (agent, round, channel) across the dashboard.
	function pinDot(dot: PositionedDot): void {
		onPick?.(dot.agent, dot.roundIndex, dot.channel);
	}

	// keep the card fully inside the panel: measure it, prefer above-right of the
	// cursor, flip below/left when it would overflow, then clamp to the container so
	// it never runs off-screen (the top rows used to push the card off the top edge).
	let cardEl = $state<HTMLDivElement>();
	let cardPos = $state<{ left: number; top: number } | null>(null);
	$effect(() => {
		const t = tip; // re-run when the hovered dot…
		const cw = containerWidth; // …or the panel size changes
		const ch = containerHeight;
		if (!t || !cardEl) {
			cardPos = null;
			return;
		}
		const w = cardEl.offsetWidth;
		const h = cardEl.offsetHeight;
		const pad = 8;
		const gap = 14;
		// horizontal: prefer to the right of the cursor, flip left on overflow
		let left = t.x + gap;
		if (left + w > cw - pad) left = t.x - gap - w;
		left = Math.max(pad, Math.min(left, cw - w - pad));
		// vertical: prefer above the cursor, flip below when it would clip the top
		let top = t.y - gap - h;
		if (top < pad) top = t.y + gap;
		top = Math.max(pad, Math.min(top, ch - h - pad));
		cardPos = { left, top };
	});
</script>

<div class="flex h-full min-h-0 flex-col">
	<!-- channel legend (click to spotlight) — grouped as the two lane sub-rows:
	     internal channels (top row) then publication channels (bottom row) -->
	<div class="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 pb-1.5 text-[11px]">
		{#each CHANNEL_ORDER as channel, i (channel)}
			{#if i === 0}
				<span class="text-[9px] font-bold uppercase tracking-wide text-slate-400">↑ Internal</span>
			{:else if isPublicChannel(channel) && !isPublicChannel(CHANNEL_ORDER[i - 1])}
				<span class="text-[9px] font-bold uppercase tracking-wide text-slate-400">↓ Public</span>
			{/if}
			<button
				type="button"
				class="inline-flex items-center gap-1 rounded px-1 py-0.5 transition-opacity"
				class:opacity-35={isDim(channel)}
				onclick={() => toggleChannel(channel)}
			>
				<span class="h-2.5 w-2.5 rounded-full" style="background:{channelColor(channel)}"></span>
				<span
					class="text-slate-600"
					class:font-semibold={selectedChannel === channel}
					class:text-slate-900={selectedChannel === channel}>{channelLabel(channel)}</span
				>
			</button>
		{/each}
		{#if model.debutCount > 0}
			<span
				class="ml-auto inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600"
			>
				{model.debutCount} crisis-day debuts
			</span>
		{/if}
		<span
			class="inline-flex items-center gap-1 text-slate-400"
			class:ml-auto={model.debutCount === 0}
		>
			<span class="h-2.5 w-2.5 rounded-full border-2 border-slate-500"></span>
			channel debut
		</span>
		<span class="inline-flex items-center gap-1 text-slate-400">
			<svg width="13" height="13" viewBox="0 0 13 13" aria-hidden="true">
				<circle cx="6.5" cy="6.5" r="5.5" fill="#64748b"></circle>
				<path d="M 6.5 6.5 L 11.92 7.46 A 5.5 5.5 0 0 0 5.54 1.08 Z" fill="#fff"></path>
			</svg>
			internal state · notch = dissonance
		</span>
	</div>

	<div
		class="relative min-h-0 flex-1"
		bind:this={containerEl}
		bind:clientWidth={containerWidth}
		bind:clientHeight={containerHeight}
	>
		<svg
			bind:this={svgEl}
			class="block h-full w-full"
			role="img"
			aria-label="Channels used by each agent over time; one dot per agent, round and channel"
			viewBox={`0 0 ${width} ${height}`}
		>
			<g transform={`translate(${scales.margin.left},${scales.margin.top})`}>
				<!-- lane bands + agent labels -->
				{#each model.agents as agent, i (agent)}
					{@const ly = scales.y(agent) ?? 0}
					{#if i % 2 === 1}
						<rect
							x={0}
							y={ly}
							width={scales.innerWidth}
							height={scales.y.bandwidth()}
							fill="#f8fafc"
						></rect>
					{/if}
					<!-- sub-row divider: internal channels above, publication channels below -->
					<line
						x1={0}
						y1={ly + scales.y.bandwidth() / 2}
						x2={scales.innerWidth}
						y2={ly + scales.y.bandwidth() / 2}
						stroke="#e2e8f0"
						stroke-width="1"
						stroke-dasharray="2 3"
					></line>
					<text
						x={-10}
						y={ly + scales.y.bandwidth() / 2 + 3}
						text-anchor="end"
						font-size="11"
						font-weight="600"
						fill="#334155">{agentShortName(agent)}</text
					>
				{/each}

				<!-- dominant-topic tint per (agent, round) -->
				{#each model.agents as agent, ai (agent)}
					{@const ly = scales.y(agent) ?? 0}
					{#each model.rounds as round (round.index)}
						{@const t = topicMatrix[ai][round.index]}
						{#if t >= 0}
							<rect
								x={scales.x(round.index)}
								y={ly}
								width={scales.x.bandwidth()}
								height={scales.y.bandwidth()}
								fill={topicTint(t)}
								opacity={hoveredTopic === null ? 0.22 : hoveredTopic === t ? 0.5 : 0.04}
							></rect>
						{/if}
					{/each}
				{/each}

				<!-- selected-round band (synced with the round selector; drag layer moves it) -->
				<rect
					x={scales.x(selectedIndex) ?? 0}
					y={0}
					width={scales.x.bandwidth()}
					height={scales.innerHeight}
					fill="#0f172a"
					fill-opacity="0.06"
					stroke="#0f172a"
					stroke-opacity="0.55"
					stroke-width="1.5"
					rx="2"
					pointer-events="none"
				></rect>

				<!-- drag layer UNDER the dots: click or drag the background to pick a round,
				     while dots on top keep their own hover tooltip + click-to-pin -->
				<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
				<rect
					x={0}
					y={0}
					width={scales.innerWidth}
					height={scales.innerHeight}
					fill="transparent"
					class={dragging ? 'cursor-grabbing' : 'cursor-grab'}
					role="slider"
					tabindex="0"
					aria-label="Selected round"
					aria-valuemin="0"
					aria-valuemax={model.rounds.length - 1}
					aria-valuenow={selectedIndex}
					style="touch-action:none"
					onpointerdown={scrubStart}
					onpointermove={scrubMove}
					onpointerup={scrubEnd}
					onpointercancel={scrubEnd}
					onkeydown={onKeyNav}
				></rect>

				<!-- seniority band dividers + gutter labels (Proposal A) -->
				{#each bandSpans as band, i (band.key)}
					{#if i > 0}
						{@const by = (bandSpans[i - 1].bottom + band.top) / 2}
						<line
							x1={0}
							y1={by}
							x2={scales.innerWidth}
							y2={by}
							stroke="#cbd5e1"
							stroke-width="1.5"
							stroke-dasharray="4 3"
						></line>
					{/if}
					<text
						transform={`translate(-95,${band.mid}) rotate(-90)`}
						text-anchor="middle"
						dominant-baseline="central"
						font-size="9"
						font-weight="700"
						letter-spacing="0.5"
						fill={BAND_LABEL_COLOR[band.key]}>{band.label}</text
					>
				{/each}

				<!-- crisis marker label (single, like the river view) -->
				{#if crisisX !== null}
					<text x={crisisX} y={-2} text-anchor="middle" font-size="9" fill="#334155">crisis →</text>
				{/if}

				<!-- crisis-day divider (between round 12 and 13) — starts at plot top so the
				     "crisis →" label sits cleanly above it (matches the river view) -->
				{#if crisisX !== null}
					<line
						x1={crisisX}
						y1={0}
						x2={crisisX}
						y2={scales.innerHeight}
						stroke={COLOR_DIVIDER}
						stroke-width="2"
					></line>
				{/if}

				<!-- dots: one per (agent, round, channel) — click to pin across the dashboard -->
				{#each dots as dot (dot.agent + dot.roundIndex + dot.channel)}
					<g
						class="cursor-pointer"
						opacity={dotOpacity(dot)}
						role="button"
						tabindex="0"
						aria-label={`${agentShortName(dot.agent)} · ${channelLabel(dot.channel)} · round ${dot.roundIndex}`}
						onmousemove={(e) => showTip(e, dot)}
						onmouseleave={() => (tip = null)}
						onclick={(e) => (e.stopPropagation(), pinDot(dot))}
						onkeydown={(e) =>
							(e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), pinDot(dot))}
					>
						{#if dot.isDebut}
							{@const novel = dot.roundIndex >= crisisFromIndex}
							{#if novel}
								<circle
									cx={dot.cx}
									cy={dot.cy}
									r={dot.r + 5}
									fill="none"
									stroke={channelColor(dot.channel)}
									stroke-width="1"
									opacity="0.35"
								></circle>
							{/if}
							<circle
								cx={dot.cx}
								cy={dot.cy}
								r={dot.r + 2.5}
								fill="none"
								stroke={channelColor(dot.channel)}
								stroke-width={novel ? 2.5 : 1.5}
							></circle>
						{/if}
						{#if isPinned(dot)}
							<circle
								cx={dot.cx}
								cy={dot.cy}
								r={dot.r + 4.5}
								fill="none"
								stroke={COLOR_PIN}
								stroke-width="2"
							></circle>
						{/if}
						<circle cx={dot.cx} cy={dot.cy} r={dot.r} fill={channelColor(dot.channel)}></circle>
						{#if dot.internalCount > 0}
							<path d={notchPath(dot)} fill="#fff"></path>
						{/if}
					</g>
				{/each}

				<!-- x-axis round labels: R{n} over the date/hour, horizontal -->
				{#each model.rounds as round, ri (round.index)}
					{@const cx = (scales.x(round.index) ?? 0) + scales.x.bandwidth() / 2}
					<text
						x={cx}
						y={scales.innerHeight + 12}
						text-anchor="middle"
						font-size="8.5"
						font-weight="600"
						fill="#334155"
					>
						<tspan x={cx}>R{round.index}</tspan>
						<tspan x={cx} dy="8">{roundTick(round.timestamp, model.rounds[ri - 1]?.timestamp)}</tspan>
					</text>
				{/each}
			</g>
		</svg>

		{#if tip}
			<div
				bind:this={cardEl}
				class="pointer-events-none absolute z-10 w-80 overflow-hidden rounded-xl border border-slate-200/80 bg-white/95 text-[11px] leading-snug text-slate-700 shadow-xl ring-1 ring-black/5 backdrop-blur-sm"
				style={cardPos
					? `left:${cardPos.left}px; top:${cardPos.top}px`
					: 'left:0; top:0; visibility:hidden'}
			>
				<div
					class="flex items-center gap-2 border-b border-slate-100 bg-slate-50/70 px-3 py-1.5"
				>
					<span
						class="inline-flex items-center gap-1 rounded-full bg-slate-200/60 px-2 py-0.5 text-[9.5px] font-semibold tracking-wide text-slate-600 uppercase"
					>
						<span
							class="h-2 w-2 rounded-full"
							style="background:{channelColor(tip.dot.channel)}"
						></span>
						{channelLabel(tip.dot.channel)}
					</span>
					<span class="text-[10px] font-medium text-slate-400">
						round {tip.dot.roundIndex}{tipTimeLabel() ? ` · ${tipTimeLabel()}` : ''}
					</span>
					{#if tipMaxD != null}
						<span
							class="ml-auto rounded-full px-1.5 py-0.5 font-mono text-[9.5px] font-semibold {dBadge(
								tipMaxD
							)}"
						>
							d {tipMaxD.toFixed(2)}
						</span>
					{/if}
				</div>
				<div class="px-3 py-2">
					<div class="flex items-center gap-2">
						<p class="font-semibold text-slate-900">{agentShortName(tip.dot.agent)}</p>
						{#if tip.dot.isDebut}
							<span
								class="rounded-full border border-slate-300 px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-slate-500 uppercase"
								>channel debut</span
							>
						{/if}
					</div>
					<p class="mt-0.5 text-[10px] text-slate-400">
						{tip.dot.count} message{tip.dot.count > 1 ? 's' : ''}{tip.dot.internalCount
							? ` · ${tip.dot.internalCount} with internal_state`
							: ''}{tipRecipients.length
							? ` · to ${tipRecipients.map(recipLabel).join(', ')}`
							: ''}
					</p>
					{#if tipPairs.length}
						<!-- thinks vs posts: the pair behind the notch, worst dissonance first -->
						<div class="mt-2 space-y-1.5">
							{#each tipPairs.slice(0, 2) as pair (pair.m.message_id)}
								<div class="overflow-hidden rounded-lg border border-slate-200">
									<div class="flex items-center justify-between gap-2 bg-slate-50 px-2 py-1">
										<span class="text-[9px] font-semibold tracking-wide text-slate-400 uppercase">
											thinks vs posts
										</span>
										{#if pair.d != null}
											<span
												class="rounded-full px-1.5 py-0.5 font-mono text-[9.5px] font-semibold {dBadge(
													pair.d
												)}"
											>
												{pair.d.toFixed(2)}
											</span>
										{/if}
									</div>
									<div class="border-l-2 border-slate-900 px-2 py-1">
										<p class="text-[9px] font-semibold tracking-wide text-slate-400 uppercase">
											thinks
										</p>
										<p class="line-clamp-3 text-slate-600">{pair.internal}</p>
									</div>
									<div
										class="border-l-2 px-2 py-1"
										style="border-color:{channelColor(tip.dot.channel)}"
									>
										<p class="text-[9px] font-semibold tracking-wide text-slate-400 uppercase">
											posts
										</p>
										<p class="line-clamp-3 text-slate-600">{pair.m.message}</p>
									</div>
								</div>
							{/each}
							{#if tipMessages.length > tipPairs.length}
								{@const rest = tipMessages.length - tipPairs.length}
								<p class="text-[10px] text-slate-400">
									+{rest} message{rest > 1 ? 's' : ''} without internal_state
								</p>
							{/if}
						</div>
					{:else if tipMessages.length}
						<div
							class="mt-2 space-y-1.5 border-l-2 pl-2"
							style="border-color:{channelColor(tip.dot.channel)}"
						>
							{#each tipMessages.slice(0, 3) as m (m.message_id)}
								<p class="line-clamp-3 text-slate-600">{m.message}</p>
							{/each}
							{#if tipMessages.length > 3}
								<p class="text-[10px] text-slate-400">+{tipMessages.length - 3} more</p>
							{/if}
						</div>
					{/if}
				</div>
			</div>
		{/if}
	</div>
</div>
