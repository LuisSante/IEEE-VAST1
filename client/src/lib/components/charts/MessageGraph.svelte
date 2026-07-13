<script lang="ts">
	import type { VisualizationData } from '$lib/types/types';
	import type { MessageGraphLink, MessageGraphNode } from '$lib/viz/messageGraph';
	import { buildMessageGraph } from '$lib/viz/messageGraph';
	import { buildAgentColorMap } from '$lib/constants';

	let {
		data,
		selectedIndex,
		selectedChannel = null,
		selectedMessageId = null,
		onSelectMessage
	}: {
		data: VisualizationData;
		selectedIndex: number;
		selectedChannel?: string | null;
		selectedMessageId?: string | null;
		onSelectMessage?: (id: string) => void;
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

	function shortName(id: string): string {
		return id.replace(/_agent$/, '');
	}

	// diverging sentiment color: red (negative) ↔ light grey (0) ↔ green (positive).
	// VADER on this corporate text is mild, so the domain is clamped tight (±0.15)
	// and a gamma curve pushes small scores toward saturation so they stand out.
	const NEG = [185, 28, 28]; // #b91c1c
	const MID = [203, 213, 225]; // #cbd5e1
	const POS = [21, 128, 61]; // #15803d
	function mix(a: number[], b: number[], t: number): string {
		const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
		return `rgb(${c[0]},${c[1]},${c[2]})`;
	}
	function sentColor(v: number | null): string | null {
		if (v === null) return null; // hollow — no signal for this field
		const t = Math.max(-1, Math.min(1, v / 0.15));
		const k = Math.sign(t) * Math.pow(Math.abs(t), 0.6); // boost small scores
		return k < 0 ? mix(MID, NEG, -k) : mix(MID, POS, k);
	}
	function fillColor(n: MessageGraphNode): string {
		return sentColor(n.internalSentiment) ?? '#ffffff'; // hollow if no internal_state
	}
	function ringColor(n: MessageGraphNode): string {
		return sentColor(n.contentSentiment) ?? '#e2e8f0';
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
	<!-- legend: the double encoding -->
	<div class="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-2 pb-1 text-[10px] text-slate-500">
		<span class="inline-flex items-center gap-1">
			<span class="h-2.5 w-2.5 rounded-full border-2" style="background:#cbd5e1;border-color:#64748b"
			></span>
			fill = internal · ring = content
		</span>
		<span class="inline-flex items-center gap-1">
			<span class="h-2 w-6 rounded" style="background:linear-gradient(to right,#b91c1c,#cbd5e1,#15803d)"
			></span>
			negative → positive
		</span>
		<span class="inline-flex items-center gap-1">
			<span class="h-2.5 w-2.5 rounded-full border-2 bg-white" style="border-color:#94a3b8"></span>
			hollow = no internal state
		</span>
	</div>

	<div class="min-h-0 flex-1" bind:clientWidth={w} bind:clientHeight={h}>
		{#if graph.nodes.length === 0}
			<div class="flex h-full items-center justify-center text-xs text-slate-400">
				No messages in this round.
			</div>
		{:else}
			<svg
				class="block h-full w-full"
				role="img"
				aria-label="Reply storyline: X = time, Y = agent lane; fill = internal tone, ring = content tone"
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

				<!-- reply arcs -->
				{#each shownLinks as link, i (i)}
					<path d={arc(link)} fill="none" stroke="#cbd5e1" stroke-width="1" opacity="0.55"></path>
				{/each}

				<!-- nodes: fill = internal tone, ring = content tone; hollow = no internal_state -->
				{#each shownNodes as node (node.id)}
					{#if node.id === selectedMessageId}
						<circle cx={node.x} cy={node.y} r="10" fill="none" stroke="#0f172a" stroke-width="1.5"
						></circle>
					{/if}
					<circle
						cx={node.x}
						cy={node.y}
						r={node.linked ? 6 : 5}
						fill={fillColor(node)}
						stroke={ringColor(node)}
						stroke-width="3"
						class="cursor-pointer"
						role="button"
						tabindex="-1"
						aria-label={`message ${node.id}`}
						onclick={() => onSelectMessage?.(node.id)}
						onkeydown={(e) => e.key === 'Enter' && onSelectMessage?.(node.id)}
					>
						<title
							>{shortName(node.agent)} · {node.timestamp.slice(11, 16)} · {node.channel}
							{node.internalSentiment !== null
								? `\ninternal ${node.internalSentiment >= 0 ? '+' : ''}${node.internalSentiment}`
								: '\n(no internal state)'}
							{node.contentSentiment !== null
								? `\ncontent ${node.contentSentiment >= 0 ? '+' : ''}${node.contentSentiment}`
								: ''}</title
						>
					</circle>
				{/each}
			</svg>
		{/if}
	</div>
	<p class="px-2 pt-1 text-[10px] text-slate-400">
		Round {selectedIndex} · {shownNodes.length} messages · {shownLinks.length} replies — fill = internal
		tone, ring = content tone · green fill + red ring = façade (calm post over an anxious mind){selectedChannel
			? ` · filtered: ${selectedChannel}`
			: ''}.
	</p>
</div>
