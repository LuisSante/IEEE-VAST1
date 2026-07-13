<script lang="ts">
	import type { VisualizationData } from '$lib/types/types';
	import { buildTopicRiver } from '$lib/viz/topicRiver';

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

	// categorical palette; the merger/leak topic is forced red so it pops
	const PALETTE = ['#3b82f6', '#14b8a6', '#f59e0b', '#a3a3a3', '#8b5cf6', '#ec4899', '#64748b'];

	let w = $state(0);
	let h = $state(0);

	const topics = $derived(data.topics);
	const activeWeights = $derived(weights ?? topics?.weights ?? []);
	const river = $derived(
		topics ? buildTopicRiver(activeWeights, topics.k, w || 680, h || 520) : null
	);
	const breachIdx = $derived(data.rounds.findIndex((r) => r.timestamp === '2046-06-05T17:00:00'));

	function isLeakTopic(i: number): boolean {
		const kw = topics?.keywords[i]?.join(' ') || '';
		return /merger|release|press/.test(kw);
	}
	function topicColor(i: number): string {
		return isLeakTopic(i) ? '#dc2626' : PALETTE[i % PALETTE.length];
	}

	let hovered = $state<number | null>(null);

	function onKey(event: KeyboardEvent, index: number): void {
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			onSelect(index);
		}
	}
</script>

<div class="flex h-full min-h-0 flex-col">
	{#if !topics || !river}
		<div class="flex h-full items-center justify-center text-xs text-slate-400">
			Sin datos de temas (topics) en el payload.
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
					<span class:font-semibold={isLeakTopic(i)} style="color:{isLeakTopic(i) ? '#dc2626' : '#475569'}"
						>{label}</span
					>
				</button>
			{/each}
		</div>

		<div class="min-h-0 flex-1" bind:clientWidth={w} bind:clientHeight={h}>
			<svg
				class="block h-full w-full"
				role="img"
				aria-label="Topic river: evolución de los temas de la conversación por round"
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

					<!-- selected round + breach markers -->
					<line
						x1={river.x(selectedIndex)}
						y1="0"
						x2={river.x(selectedIndex)}
						y2={river.innerHeight}
						stroke="#0f172a"
						stroke-width="1.5"
						opacity="0.35"
					></line>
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
							>brecha</text
						>
					{/if}

					<!-- click columns + sparse labels -->
					{#each data.rounds as round, idx (idx)}
						<rect
							x={river.x(idx) - river.innerWidth / data.rounds.length / 2}
							y="0"
							width={river.innerWidth / data.rounds.length}
							height={river.innerHeight}
							fill="transparent"
							class="cursor-pointer"
							role="button"
							tabindex="0"
							aria-label={`Round ${idx} · ${round.timestamp}`}
							onclick={() => onSelect(idx)}
							onkeydown={(e) => onKey(e, idx)}
						>
							<title>{round.timestamp}</title>
						</rect>
						<text
							transform={`translate(${river.x(idx)},${river.innerHeight + 8}) rotate(-45)`}
							text-anchor="end"
							font-size="8"
							fill="#94a3b8"
						>
							{round.timestamp.startsWith('2046-06-05')
								? round.timestamp.slice(11, 13) + 'h'
								: round.timestamp.slice(5, 10)}
						</text>
					{/each}
				</g>
			</svg>
		</div>
	{/if}
</div>
