<script lang="ts">
	import type { VisualizationData } from '$lib/types/types';
	import {
		buildChannelSwimlanes,
		buildSwimlaneScales,
		layoutSwimlaneDots
	} from '$lib/viz/channelSwimlanes';
	import { CHANNEL_ORDER, agentShortName, channelColor, channelLabel, roundTick } from '$lib/constants';
	import { topicColor } from '$lib/topicColors';

	let {
		data,
		selectedChannel = $bindable(null),
		selectedAgent = null,
		selectedRound = null,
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
		/** click a dot → pin its (agent, round, channel) across the dashboard. */
		onPick?: (agent: string, round: number, channel: string) => void;
		/** topic highlighted by the global legend (dim other-topic cells). */
		hoveredTopic?: number | null;
	} = $props();

	const COLOR_PIN = '#0f172a';

	const COLOR_BREACH = '#dc2626';

	let containerWidth = $state(0);
	let containerHeight = $state(0);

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

				<!-- crisis-day divider (between round 12 and 13) -->
				{#if crisisX !== null}
					<line
						x1={crisisX}
						y1={-8}
						x2={crisisX}
						y2={scales.innerHeight}
						stroke={COLOR_BREACH}
						stroke-width="2"
					></line>
				{/if}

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
					<text
						x={mx}
						y={-11}
						text-anchor="middle"
						font-size="9"
						fill={COLOR_BREACH}
						font-weight="500">{marker.label}</text
					>
				{/each}

				<!-- dots: one per (agent, round, channel) — click to pin across the dashboard -->
				{#each dots as dot (dot.agent + dot.roundIndex + dot.channel)}
					<g
						class="cursor-pointer"
						opacity={dotOpacity(dot)}
						role="button"
						tabindex="0"
						aria-label={`${agentShortName(dot.agent)} · ${channelLabel(dot.channel)} · round ${dot.roundIndex}`}
						onclick={() => onPick?.(dot.agent, dot.roundIndex, dot.channel)}
						onkeydown={(e) =>
							(e.key === 'Enter' || e.key === ' ') &&
							(e.preventDefault(), onPick?.(dot.agent, dot.roundIndex, dot.channel))}
					>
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
	</div>
</div>
