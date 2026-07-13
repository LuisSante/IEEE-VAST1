<script lang="ts">
	import {
		forceSimulation,
		forceLink,
		forceManyBody,
		forceCenter,
		forceCollide
	} from 'd3';
	import type { VisualizationRound } from '$lib/types/types';
	import {
		buildAgentNetwork,
		nodeRadius,
		type NetworkNode,
		type NetworkLink
	} from '$lib/viz/agentNetwork';

	let {
		round,
		colorByAgent,
		selectedChannel = null
	}: {
		round: VisualizationRound;
		colorByAgent: Record<string, string>;
		selectedChannel?: string | null;
	} = $props();

	let w = $state(0);
	let h = $state(0);

	const graph = $derived(buildAgentNetwork(round, selectedChannel));

	let nodes = $state<NetworkNode[]>([]);
	let links = $state<NetworkLink[]>([]);

	$effect(() => {
		const g = graph;
		const width = w || 640;
		const height = h || 320;
		if (!g.nodes.length || width < 20) {
			nodes = [];
			links = [];
			return;
		}
		const simNodes: NetworkNode[] = g.nodes.map((n) => ({ ...n }));
		const simLinks: NetworkLink[] = g.links.map((l) => ({ ...l }));
		const sim = forceSimulation(simNodes)
			.force('link', forceLink<NetworkNode, NetworkLink>(simLinks).id((d) => d.id).distance(95))
			.force('charge', forceManyBody().strength(-320))
			.force('center', forceCenter(width / 2, height / 2))
			.force('collide', forceCollide().radius((d) => nodeRadius((d as NetworkNode).messages) + 10))
			.stop();
		for (let i = 0; i < 320; i++) sim.tick();
		// clamp inside bounds
		for (const n of simNodes) {
			const r = nodeRadius(n.messages) + 2;
			n.x = Math.max(r, Math.min(width - r, n.x ?? width / 2));
			n.y = Math.max(r + 14, Math.min(height - r, n.y ?? height / 2));
		}
		nodes = simNodes;
		links = simLinks;
	});

	function shortName(id: string): string {
		return id.replace(/_agent$/, '');
	}

	// endpoint offset so the arrow lands on the node border, not its center
	function endpoint(l: NetworkLink): { x1: number; y1: number; x2: number; y2: number } {
		const s = l.source as NetworkNode;
		const t = l.target as NetworkNode;
		const dx = (t.x ?? 0) - (s.x ?? 0);
		const dy = (t.y ?? 0) - (s.y ?? 0);
		const dist = Math.hypot(dx, dy) || 1;
		const tr = nodeRadius(t.messages) + 6;
		const sr = nodeRadius(s.messages) + 2;
		return {
			x1: (s.x ?? 0) + (dx / dist) * sr,
			y1: (s.y ?? 0) + (dy / dist) * sr,
			x2: (t.x ?? 0) - (dx / dist) * tr,
			y2: (t.y ?? 0) - (dy / dist) * tr
		};
	}
</script>

<div class="h-full w-full" bind:clientWidth={w} bind:clientHeight={h}>
	{#if nodes.length === 0}
		<div class="flex h-full items-center justify-center text-xs text-slate-400">
			Sin interacciones entre agentes en este round.
		</div>
	{:else}
		<svg class="block h-full w-full" role="img" aria-label="Red de agentes del round seleccionado">
			<defs>
				<marker
					id="net-arrow"
					viewBox="0 0 10 10"
					refX="9"
					refY="5"
					markerWidth="6"
					markerHeight="6"
					orient="auto-start-reverse"
				>
					<path d="M0 0 L10 5 L0 10 z" fill="#94a3b8"></path>
				</marker>
			</defs>

			{#each links as link (`${(link.source as NetworkNode).id}->${(link.target as NetworkNode).id}`)}
				{@const e = endpoint(link)}
				<line
					x1={e.x1}
					y1={e.y1}
					x2={e.x2}
					y2={e.y2}
					stroke="#94a3b8"
					stroke-width={Math.min(1 + link.count * 0.7, 5)}
					opacity="0.5"
					marker-end="url(#net-arrow)"
				></line>
			{/each}

			{#each nodes as node (node.id)}
				<g transform={`translate(${node.x},${node.y})`}>
					<circle
						r={nodeRadius(node.messages)}
						fill={colorByAgent[node.id] || '#64748b'}
						fill-opacity={node.messages === 0 ? 0.35 : 0.9}
						stroke="#ffffff"
						stroke-width="1.5"
					></circle>
					<text
						y={nodeRadius(node.messages) + 11}
						text-anchor="middle"
						font-size="10"
						fill="#334155"
					>
						{shortName(node.id)}
					</text>
					<title>{node.id} · {node.messages} msgs</title>
				</g>
			{/each}
		</svg>
	{/if}
</div>
