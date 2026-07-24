<script lang="ts">
	import type { VisualizationData } from '$lib/types/types';
	import { roundTick } from '$lib/constants';
	import { buildTopicRiver } from '$lib/viz/topicRiver';
	import { LEAK_COLOR, topicColor as sharedTopicColor, isLeakTopic as sharedIsLeak } from '$lib/topicColors';
	import AgentTopicHeatmap from '$lib/components/charts/AgentTopicHeatmap.svelte';

	let {
		data,
		selectedIndex,
		onSelect,
		weights = null,
		hoveredTopic = null
	}: {
		data: VisualizationData;
		selectedIndex: number;
		onSelect: (index: number) => void;
		/** override per-round topic weights (e.g. filtered by channel); falls back to global. */
		weights?: number[][] | null;
		/** topic highlighted by the global legend (dim the rest). */
		hoveredTopic?: number | null;
	} = $props();

	let w = $state(0);
	let h = $state(0);

	const topics = $derived(data.topics);
	const activeWeights = $derived(weights ?? topics?.weights ?? []);
	const river = $derived(
		topics ? buildTopicRiver(activeWeights, topics.k, w || 680, h || 520) : null
	);
	const breachIdx = $derived(data.rounds.findIndex((r) => r.timestamp === '2046-06-05T17:00:00'));
	// first crisis-day round → the pre-crisis / crisis boundary sits just before it
	const crisisStart = $derived(data.rounds.findIndex((r) => r.timestamp.startsWith('2046-06-05')));
	const crisisX = $derived(
		river && crisisStart > 0
			? ((river.x(crisisStart - 1) ?? 0) + (river.x(crisisStart) ?? 0)) / 2
			: null
	);

	function isLeakTopic(i: number): boolean {
		return sharedIsLeak(topics?.keywords[i]);
	}
	function topicColor(i: number): string {
		return sharedTopicColor(i, topics?.keywords[i]);
	}

	// ── drag-to-select a round across the river ─────────────────────────────────
	let dragging = $state(false);
	let svgEl: SVGSVGElement | undefined;
	const colW = $derived(river ? river.innerWidth / Math.max(1, data.rounds.length) : 0);

	// hover/drag tooltip: shows the Influence heatmap for the round under the cursor
	let tipRound = $state<number | null>(null);
	let tipX = $state(0);

	function roundAtX(clientX: number): number {
		if (!river || !svgEl) return selectedIndex;
		const rect = svgEl.getBoundingClientRect();
		const localX =
			((clientX - rect.left) / Math.max(1, rect.width)) * (w || 680) - river.margin.left;
		let best = 0;
		let bestD = Infinity;
		for (let i = 0; i < data.rounds.length; i++) {
			const d = Math.abs(river.x(i) - localX);
			if (d < bestD) ((bestD = d), (best = i));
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
		onSelect(roundAtX(ev.clientX));
	}
	function hoverMove(ev: PointerEvent): void {
		if (svgEl) tipX = ev.clientX - svgEl.getBoundingClientRect().left;
		tipRound = roundAtX(ev.clientX);
		if (dragging) onSelect(tipRound);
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
		if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') {
			onSelect(Math.min(data.rounds.length - 1, selectedIndex + 1));
			ev.preventDefault();
		} else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') {
			onSelect(Math.max(0, selectedIndex - 1));
			ev.preventDefault();
		}
	}
</script>

<div class="flex h-full min-h-0 flex-col">
	{#if !topics || !river}
		<div class="flex h-full items-center justify-center text-xs text-slate-400">
			No topic data in the payload.
		</div>
	{:else}
		<div class="relative min-h-0 flex-1" bind:clientWidth={w} bind:clientHeight={h}>
			<svg
				bind:this={svgEl}
				class="block h-full w-full"
				role="img"
				aria-label="Topic river: evolution of conversation topics per round"
				viewBox={`0 0 ${w || 680} ${h || 520}`}
			>
				<g transform={`translate(${river.margin.left},${river.margin.top})`}>
					{#each river.areas as a (a.topicIndex)}
						<path
							d={a.path}
							fill={topicColor(a.topicIndex)}
							opacity={hoveredTopic === null ? 0.85 : hoveredTopic === a.topicIndex ? 0.95 : 0.12}
						></path>
					{/each}

					<!-- selected-round band (visible from the start; drag to move) -->
					<rect
						x={river.x(selectedIndex) - colW / 2}
						y="0"
						width={colW}
						height={river.innerHeight}
						fill="#0f172a"
						fill-opacity="0.06"
						stroke="#0f172a"
						stroke-opacity="0.55"
						stroke-width="1.5"
						rx="2"
						pointer-events="none"
					></rect>
					{#if crisisX !== null}
						<line
							x1={crisisX}
							y1="0"
							x2={crisisX}
							y2={river.innerHeight}
							stroke="#0f172a"
							stroke-width="1.5"
							opacity="0.55"
						></line>
						<text x={crisisX} y="-2" text-anchor="middle" font-size="9" fill="#334155"
							>crisis →</text
						>
					{/if}
					{#if breachIdx >= 0}
						<line
							x1={river.x(breachIdx)}
							y1="0"
							x2={river.x(breachIdx)}
							y2={river.innerHeight}
							stroke="#dc2626"
							stroke-width="1"
							stroke-dasharray="2 2"
							opacity="0.7"
						></line>
						<text x={river.x(breachIdx)} y="-2" text-anchor="middle" font-size="9" fill="#dc2626"
							>breach</text
						>
					{/if}

					<!-- round labels: R{n} over the date/hour, horizontal -->
					{#each data.rounds as _round, idx (idx)}
						<text
							x={river.x(idx)}
							y={river.innerHeight + 12}
							text-anchor="middle"
							font-size="7"
							font-weight="600"
							fill="#334155"
						>
							<tspan x={river.x(idx)}>R{idx}</tspan>
							<tspan x={river.x(idx)} dy="8">{roundTick(_round.timestamp, data.rounds[idx - 1]?.timestamp)}</tspan>
						</text>
					{/each}

					<!-- drag layer: click or drag across to pick a round -->
					<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
					<rect
						x="0"
						y="0"
						width={river.innerWidth}
						height={river.innerHeight}
						fill="transparent"
						class={dragging ? 'cursor-grabbing' : 'cursor-grab'}
						role="slider"
						tabindex="0"
						aria-label="Selected round"
						aria-valuemin="0"
						aria-valuemax={data.rounds.length - 1}
						aria-valuenow={selectedIndex}
						style="touch-action:none"
						onpointerdown={scrubStart}
						onpointermove={hoverMove}
						onpointerup={scrubEnd}
						onpointercancel={scrubEnd}
						onpointerleave={() => (tipRound = null)}
						onkeydown={onKeyNav}
					></rect>
				</g>
			</svg>

			<!-- hover/drag tooltip: Influence per round + aggregate, floated on the side
			     opposite the cursor so it doesn't cover the river region being read -->
			{#if tipRound !== null && topics?.influence_by_round}
				<div
					class="pointer-events-none absolute top-1 z-20 w-[290px] space-y-1.5 rounded-lg border border-slate-200 bg-white/95 p-2 shadow-xl"
					style={`left:${tipX > (w || 680) / 2 ? 4 : Math.max(4, (w || 680) - 296)}px`}
				>
					<div>
						<div class="mb-0.5 text-[11px] font-semibold text-slate-700">
							Influence · round {tipRound}
						</div>
						<div class="h-[156px]">
							<AgentTopicHeatmap
								{topics}
								influence={topics.influence_by_round[tipRound]}
								showLegend={false}
								compact
							/>
						</div>
					</div>
					<div>
						<div class="mb-0.5 text-[11px] font-semibold text-slate-700">Influence · aggregate</div>
						<div class="h-[188px]">
							<AgentTopicHeatmap {topics} influence={topics.influence} compact />
						</div>
					</div>
				</div>
			{/if}
		</div>
	{/if}
</div>
