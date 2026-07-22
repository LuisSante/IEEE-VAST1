<script lang="ts">
	import type { VisualizationData } from '$lib/types/types';
	import {
		buildChannelSwimlanes,
		buildSwimlaneScales,
		layoutSwimlaneDots
	} from '$lib/viz/channelSwimlanes';
	import {
		CHANNEL_ORDER,
		agentShortName,
		channelColor,
		channelLabel
	} from '$lib/constants';

	let {
		data,
		selectedChannel = $bindable(null)
	}: {
		data: VisualizationData;
		/** click a legend swatch to spotlight one channel (dim the rest). */
		selectedChannel?: string | null;
	} = $props();

	const COLOR_BREACH = '#dc2626';

	let containerWidth = $state(0);
	let containerHeight = $state(0);

	const model = $derived(buildChannelSwimlanes(data));
	const width = $derived(Math.max(containerWidth, 640));
	const height = $derived(Math.max(containerHeight, model.agents.length * 44 + 60));
	const scales = $derived(buildSwimlaneScales(model.agents, model.rounds, width, height));
	const dots = $derived(layoutSwimlaneDots(model.dots, scales, model.maxCount));

	function label(round: { timestamp: string; breachDay: boolean }): string {
		return round.breachDay ? `${round.timestamp.slice(11, 13)}h` : round.timestamp.slice(5, 10);
	}
	function isDim(channel: string): boolean {
		return selectedChannel !== null && selectedChannel !== channel;
	}
	function toggleChannel(channel: string): void {
		selectedChannel = selectedChannel === channel ? null : channel;
	}
</script>

<div class="flex h-full min-h-0 flex-col">
	<!-- channel legend (click to spotlight) -->
	<div class="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 pb-1.5 text-[11px]">
		{#each CHANNEL_ORDER as channel (channel)}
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
		<span class="ml-auto inline-flex items-center gap-1 text-slate-400">
			<span class="h-2.5 w-2.5 rounded-full border-2 border-slate-500"></span>
			channel debut
		</span>
	</div>

	<div class="min-h-0 flex-1" bind:clientWidth={containerWidth} bind:clientHeight={containerHeight}>
		<svg
			class="block h-full w-full"
			role="img"
			aria-label="Channels used by each agent over time; one dot per agent, round and channel"
			viewBox={`0 0 ${width} ${height}`}
		>
			<g transform={`translate(${scales.margin.left},${scales.margin.top})`}>
				<!-- crisis-day background shade -->
				{#each model.rounds.filter((r) => r.breachDay) as round (round.index)}
					<rect
						x={scales.x(round.index)}
						y={-6}
						width={scales.x.bandwidth()}
						height={scales.innerHeight + 6}
						fill={COLOR_BREACH}
						opacity="0.05"
					></rect>
				{/each}

				<!-- lane bands + agent labels -->
				{#each model.agents as agent, i (agent)}
					{@const ly = scales.y(agent) ?? 0}
					{#if i % 2 === 1}
						<rect x={0} y={ly} width={scales.innerWidth} height={scales.y.bandwidth()} fill="#f8fafc"
						></rect>
					{/if}
					<line
						x1={0}
						y1={ly + scales.y.bandwidth() / 2}
						x2={scales.innerWidth}
						y2={ly + scales.y.bandwidth() / 2}
						stroke="#eef2f6"
						stroke-width="1"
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

				<!-- breach / embargo markers -->
				{#each model.markers as marker (marker.label)}
					{@const mx = (scales.x(marker.index) ?? 0) + scales.x.bandwidth() / 2}
					<line
						x1={mx}
						y1={-8}
						x2={mx}
						y2={scales.innerHeight}
						stroke={COLOR_BREACH}
						stroke-width="1"
						stroke-dasharray="2 2"
						opacity="0.8"
					></line>
					<text x={mx} y={-11} text-anchor="middle" font-size="9" fill={COLOR_BREACH} font-weight="500"
						>{marker.label}</text
					>
				{/each}

				<!-- dots: one per (agent, round, channel) -->
				{#each dots as dot (dot.agent + dot.roundIndex + dot.channel)}
					<g opacity={isDim(dot.channel) ? 0.12 : 1}>
						{#if dot.isDebut}
							<circle
								cx={dot.cx}
								cy={dot.cy}
								r={dot.r + 2.5}
								fill="none"
								stroke={channelColor(dot.channel)}
								stroke-width="1.5"
							></circle>
						{/if}
						<circle cx={dot.cx} cy={dot.cy} r={dot.r} fill={channelColor(dot.channel)}>
							<title
								>{agentShortName(dot.agent)} · {channelLabel(dot.channel)} · {dot.count} msg{dot.count >
								1
									? 's'
									: ''}{dot.isDebut ? ' · debut' : ''}</title
							>
						</circle>
					</g>
				{/each}

				<!-- x-axis round labels (vertical) -->
				{#each model.rounds as round (round.index)}
					<text
						transform={`translate(${(scales.x(round.index) ?? 0) + scales.x.bandwidth() / 2},${scales.innerHeight + 6}) rotate(-90)`}
						text-anchor="end"
						dominant-baseline="central"
						font-size="8.5"
						fill="#94a3b8">round {round.index}</text
					>
				{/each}
			</g>
		</svg>
	</div>
</div>
