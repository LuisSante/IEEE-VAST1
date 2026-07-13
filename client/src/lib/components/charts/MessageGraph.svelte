<script lang="ts">
	import type { VisualizationData } from '$lib/types/types';
	import type { MessageGraphLink, MessageGraphNode } from '$lib/viz/messageGraph';
	import { buildMessageGraph } from '$lib/viz/messageGraph';
	import { buildAgentColorMap, CHANNEL_DOT, UNKNOWN_AGENT_COLOR } from '$lib/constants';

	let {
		data,
		selectedIndex,
		selectedChannel = null
	}: {
		data: VisualizationData;
		selectedIndex: number;
		selectedChannel?: string | null;
	} = $props();

	let w = $state(0);
	let h = $state(0);

	const colorByAgent = $derived(buildAgentColorMap(data.agent_ids));
	const graph = $derived(buildMessageGraph(data, selectedIndex, w || 680, h || 480));

	// channel filter (top-bar hamburger): show only the picked channel's messages,
	// and only the reply arcs whose both endpoints survive the filter
	const shownNodes = $derived(
		graph.nodes.filter((n) => !selectedChannel || n.channel === selectedChannel)
	);
	const shownLinks = $derived(
		graph.links.filter(
			(l) => !selectedChannel || (l.srcChannel === selectedChannel && l.tgtChannel === selectedChannel)
		)
	);

	function nodeColor(n: MessageGraphNode): string {
		return colorByAgent[n.agent] ?? UNKNOWN_AGENT_COLOR;
	}
	function shortName(id: string): string {
		return id.replace(/_agent$/, '');
	}
	// gentle arc bowing upward; more curve for longer reaches
	function arc(l: MessageGraphLink): string {
		const mx = (l.x1 + l.x2) / 2;
		const dist = Math.hypot(l.x2 - l.x1, l.y2 - l.y1);
		const my = Math.min(l.y1, l.y2) - Math.min(38, 8 + dist * 0.12);
		return `M ${l.x1} ${l.y1} Q ${mx} ${my} ${l.x2} ${l.y2}`;
	}
</script>

<div class="flex h-full min-h-0 flex-col">
	<div class="min-h-0 flex-1" bind:clientWidth={w} bind:clientHeight={h}>
		{#if graph.nodes.length === 0}
			<div class="flex h-full items-center justify-center text-xs text-slate-400">
				No messages in this round.
			</div>
		{:else}
			<svg
				class="block h-full w-full"
				role="img"
				aria-label="Reply storyline of the selected round: X = time, Y = agent lane, edges = responding_to"
				viewBox={`0 0 ${w || 680} ${h || 480}`}
			>
				<!-- lane baselines + labels -->
				{#each graph.lanes as lane (lane.agent)}
					<line
						x1={graph.innerLeft}
						y1={lane.y}
						x2={graph.innerRight}
						y2={lane.y}
						stroke="#eef2f6"
						stroke-width="1"
					></line>
					<text
						x={graph.innerLeft - 8}
						y={lane.y}
						text-anchor="end"
						dominant-baseline="middle"
						font-size="10"
						font-weight="500"
						fill={colorByAgent[lane.agent]}
					>
						{shortName(lane.agent)}
					</text>
				{/each}

				<!-- time axis ticks -->
				{#each graph.ticks as tick, i (i)}
					<line
						x1={tick.x}
						y1={graph.innerTop}
						x2={tick.x}
						y2={graph.innerBottom}
						stroke="#f1f5f9"
						stroke-width="1"
					></line>
					<text x={tick.x} y={graph.innerBottom + 14} text-anchor="middle" font-size="9" fill="#94a3b8">
						{tick.label}
					</text>
				{/each}

				<!-- reply arcs: orange if the reply produced a public post -->
				{#each shownLinks as link, i (i)}
					<path
						d={arc(link)}
						fill="none"
						stroke={link.toPublic ? CHANNEL_DOT.public : '#cbd5e1'}
						stroke-width={link.toPublic ? 1.6 : 1}
						opacity={link.toPublic ? 0.9 : 0.6}
					></path>
				{/each}

				<!-- nodes: agent color as fill (keeps identity); public FleX posts get a
				     bold orange ring + full opacity so they always stand out -->
				{#each shownNodes as node (node.id)}
					<circle
						cx={node.x}
						cy={node.y}
						r={node.isPublic ? 7 : node.linked ? 5.5 : 4}
						fill={nodeColor(node)}
						opacity={node.isPublic || node.linked ? 0.95 : 0.4}
						stroke={node.isPublic ? CHANNEL_DOT.public : 'none'}
						stroke-width={node.isPublic ? 3 : 0}
					>
						<title>{node.id} · {shortName(node.agent)} · {node.timestamp.slice(11, 16)} · {node.channel}</title>
					</circle>
				{/each}
			</svg>
		{/if}
	</div>
	<p class="px-2 pt-1 text-[10px] text-slate-400">
		Round {selectedIndex} · {shownNodes.length} messages · {shownLinks.length} replies — X = message time,
		Y = agent lane, arc = responding_to · orange ring = public FleX post{selectedChannel
			? ` · filtered: ${selectedChannel}`
			: ''}.
	</p>
</div>
