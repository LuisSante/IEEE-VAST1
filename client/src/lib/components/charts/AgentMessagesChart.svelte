<script lang="ts">
	import type { VisualizationData } from '$lib/types/types';
	import { CHART_HEIGHT, FALLBACK_CHART_WIDTH } from '$lib/constants';
	import { buildAgentTimeline } from '$lib/viz/agentTimeline';

	let {
		data,
		colorByAgent,
		selectedIndex,
		onSelect
	}: {
		data: VisualizationData;
		colorByAgent: Record<string, string>;
		selectedIndex: number;
		onSelect: (index: number) => void;
	} = $props();

	let containerWidth = $state(0);

	const width = $derived(Math.max(containerWidth, FALLBACK_CHART_WIDTH));
	const chart = $derived(buildAgentTimeline(data, width));

	function handleMarkerKeydown(event: KeyboardEvent, index: number): void {
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			onSelect(index);
		}
	}
</script>

<section
	class="min-h-0 overflow-hidden border-t border-slate-200 bg-white shadow-[0_8px_24px_rgba(23,32,51,0.08)]"
>
	<div
		class="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-center lg:justify-between"
	>
		<h2 class="text-base leading-5 font-semibold">Messages By Agent</h2>
		<div class="flex flex-wrap gap-x-3 gap-y-2 lg:justify-end">
			{#each data.agent_ids as agentId (agentId)}
				<span class="inline-flex items-center gap-1.5 text-xs whitespace-nowrap text-slate-500">
					<span class="h-[9px] w-[9px] rounded-full" style={`background:${colorByAgent[agentId]}`}
					></span>
					{agentId}
				</span>
			{/each}
		</div>
	</div>

	<div class="h-[215px] px-[18px] pt-3 pb-4" bind:clientWidth={containerWidth}>
		<svg
			class="block h-full w-full"
			role="img"
			aria-label="Time series of message counts by agent"
			viewBox={`0 0 ${width} ${CHART_HEIGHT}`}
		>
			<!-- axes -->
			<line
				x1={chart.margin.left}
				y1={chart.baselineY}
				x2={chart.margin.left + chart.innerWidth}
				y2={chart.baselineY}
				stroke="#9aa4b2"
				stroke-width="1"
			></line>
			<line
				x1={chart.margin.left}
				y1={chart.margin.top}
				x2={chart.margin.left}
				y2={chart.baselineY}
				stroke="#9aa4b2"
				stroke-width="1"
			></line>

			<!-- y gridlines + labels -->
			{#each chart.yTicks as tick (tick)}
				<line
					x1={chart.margin.left}
					y1={chart.y(tick)}
					x2={chart.margin.left + chart.innerWidth}
					y2={chart.y(tick)}
					stroke="#e4e8ef"
					stroke-width="1"
				></line>
				<text
					x={chart.margin.left - 10}
					y={chart.y(tick) + 4}
					fill="#667085"
					font-size="11"
					text-anchor="end"
				>
					{tick}
				</text>
			{/each}

			<!-- agent series -->
			{#each data.agent_ids as agentId (agentId)}
				<polyline
					points={chart.agentPoints(agentId)}
					fill="none"
					stroke={colorByAgent[agentId]}
					stroke-width="2.5"
					stroke-linejoin="round"
					stroke-linecap="round"
				></polyline>
			{/each}

			<!-- round markers -->
			{#each data.timeline as round, index (index)}
				<circle
					cx={chart.x(index)}
					cy={chart.baselineY}
					r={selectedIndex === index ? 5 : 3}
					fill={selectedIndex === index ? '#111827' : '#ffffff'}
					stroke={selectedIndex === index ? '#111827' : '#6b7280'}
					stroke-width="1.5"
					class="cursor-pointer"
					role="button"
					tabindex="0"
					aria-label={`Select round ${round.timestamp}`}
					onclick={() => onSelect(index)}
					onkeydown={(event) => handleMarkerKeydown(event, index)}
				>
					<title>{round.timestamp}</title>
				</circle>

				{#if index % 3 === 0 || index === data.timeline.length - 1}
					<text
						x={chart.x(index)}
						y={CHART_HEIGHT - 14}
						fill="#667085"
						font-size="11"
						text-anchor="middle"
					>
						{round.timestamp.slice(5, 10)}
					</text>
				{/if}
			{/each}
		</svg>
	</div>
</section>
