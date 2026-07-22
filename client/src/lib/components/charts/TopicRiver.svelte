<script lang="ts">
	import type { VisualizationData } from '$lib/types/types';
	import { buildTopicRiver } from '$lib/viz/topicRiver';
	import { LEAK_COLOR, topicColor as sharedTopicColor, isLeakTopic as sharedIsLeak } from '$lib/topicColors';

	let {
		data,
		selectedIndex,
		onSelect,
		weights = null
	}: {
		data: VisualizationData;
		selectedIndex: number;
		onSelect: (index: number) => void;
		/** override per-round topic weights (e.g. filtered by channel); falls back to global. */
		weights?: number[][] | null;
	} = $props();

	let w = $state(0);
	let h = $state(0);

	const topics = $derived(data.topics);
	const activeWeights = $derived(weights ?? topics?.weights ?? []);
	const river = $derived(
		topics ? buildTopicRiver(activeWeights, topics.k, w || 680, h || 520) : null
	);
	const breachIdx = $derived(data.rounds.findIndex((r) => r.timestamp === '2046-06-05T17:00:00'));

	function isLeakTopic(i: number): boolean {
		return sharedIsLeak(topics?.keywords[i]);
	}
	function topicColor(i: number): string {
		return sharedTopicColor(i, topics?.keywords[i]);
	}

	let hovered = $state<number | null>(null);

	// ── drag-to-select a round across the river ─────────────────────────────────
	let dragging = $state(false);
	let svgEl: SVGSVGElement | undefined;
	const colW = $derived(river ? river.innerWidth / Math.max(1, data.rounds.length) : 0);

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
	function scrubMove(ev: PointerEvent): void {
		if (dragging) onSelect(roundAtX(ev.clientX));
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
		<!-- legend -->
		<div class="flex flex-wrap gap-x-3 gap-y-1 px-1 pb-1 text-[10px]">
			{#each topics.labels as label, i (i)}
				<button
					class="inline-flex items-center gap-1 transition-opacity"
					style="opacity:{hovered === null || hovered === i ? 1 : 0.35}"
					onmouseenter={() => (hovered = i)}
					onmouseleave={() => (hovered = null)}
				>
					<span class="h-2 w-2 rounded-sm" style="background:{topicColor(i)}"></span>
					<span class:font-semibold={isLeakTopic(i)} style="color:{isLeakTopic(i) ? LEAK_COLOR : '#475569'}"
						>T{i}: {label}</span
					>
				</button>
			{/each}
		</div>

		<div class="min-h-0 flex-1" bind:clientWidth={w} bind:clientHeight={h}>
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
							opacity={hovered === null ? 0.85 : hovered === a.topicIndex ? 0.95 : 0.15}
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

					<!-- round labels -->
					{#each data.rounds as _round, idx (idx)}
						<text
							transform={`translate(${river.x(idx)},${river.innerHeight + 5}) rotate(-90)`}
							text-anchor="end"
							dominant-baseline="central"
							font-size="8"
							fill="#94a3b8">round {idx}</text
						>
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
						onpointermove={scrubMove}
						onpointerup={scrubEnd}
						onpointercancel={scrubEnd}
						onkeydown={onKeyNav}
					></rect>
				</g>
			</svg>
		</div>
	{/if}
</div>
