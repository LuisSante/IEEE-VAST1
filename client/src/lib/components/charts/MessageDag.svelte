<script lang="ts">
	import { scaleLinear, scalePoint } from 'd3';
	import type { VisualizationData } from '$lib/types/types';
	import { buildMessageDag, type DagNode } from '$lib/viz/messageDag';
	import { topicColor } from '$lib/topicColors';

	let {
		data,
		onSelect
	}: {
		data: VisualizationData;
		onSelect: (roundIndex: number) => void;
	} = $props();

	let w = $state(0);
	let h = $state(0);

	const MARGIN = { top: 16, right: 12, bottom: 22, left: 92 };
	const dag = $derived(buildMessageDag(data));
	const roundCount = $derived(data.rounds.length);
	const breachIdx = $derived(data.rounds.findIndex((r) => r.timestamp === '2046-06-05T17:00:00'));

	const layout = $derived.by(() => {
		const width = w || 680;
		const height = h || 520;
		const iw = Math.max(10, width - MARGIN.left - MARGIN.right);
		const ih = Math.max(10, height - MARGIN.top - MARGIN.bottom);
		const x = scaleLinear().domain([0, Math.max(1, roundCount - 1)]).range([0, iw]);
		const y = scalePoint<string>().domain(dag.channels).range([ih, 0]).padding(0.5);
		const band = (iw / roundCount) * 0.8;
		const pos = new Map<string, { x: number; y: number }>();
		// small deterministic vertical jitter to reduce overlap within a lane
		const jit = (id: string) => {
			let s = 0;
			for (let i = 0; i < id.length; i++) s = (s * 31 + id.charCodeAt(i)) % 97;
			return (s / 97 - 0.5) * 18;
		};
		for (const n of dag.nodes) {
			pos.set(n.id, {
				x: x(n.roundIndex) + (n.frac - 0.5) * band,
				y: (y(n.channel) ?? ih / 2) + jit(n.id)
			});
		}
		return { x, y, iw, ih, pos, band };
	});

	function color(n: DagNode): string {
		if (n.topic === null) return '#cbd5e1';
		return topicColor(n.topic, data.topics?.keywords[n.topic]);
	}
	function shortName(id: string): string {
		return (id || '').replace(/_agent$/, '');
	}
	function laneLabel(ch: string): string {
		return ch.replace('_post', '').replace('_chat', '').replace('_huddle', '');
	}
</script>

<div class="flex h-full min-h-0 flex-col">
	<div class="flex flex-wrap gap-x-3 gap-y-0.5 px-2 pb-1 text-[10px]">
		{#each data.topics?.labels ?? [] as label, t (t)}
			<span class="inline-flex items-center gap-1 text-slate-500">
				<span class="h-2 w-2 rounded-sm" style={`background:${topicColor(t, data.topics?.keywords[t])}`}
				></span>T{t}: {label}
			</span>
		{/each}
	</div>
	<div class="min-h-0 flex-1" bind:clientWidth={w} bind:clientHeight={h}>
		<svg
			class="block h-full w-full"
			role="img"
			aria-label="Message graph: time × channel, edges = actual responding_to links"
			viewBox={`0 0 ${w || 680} ${h || 520}`}
		>
			<g transform={`translate(${MARGIN.left},${MARGIN.top})`}>
				<!-- lane guides + labels -->
				{#each dag.channels as ch (ch)}
					{@const ly = layout.y(ch) ?? 0}
					<line x1="0" y1={ly} x2={layout.iw} y2={ly} stroke="#f1f5f9" stroke-width="1"></line>
					<text x="-8" y={ly + 3} text-anchor="end" font-size="9.5" fill="#94a3b8" class="font-mono"
						>{laneLabel(ch)}</text
					>
				{/each}

				<!-- breach marker -->
				{#if breachIdx >= 0}
					<line x1={layout.x(breachIdx)} y1="0" x2={layout.x(breachIdx)} y2={layout.ih}
						stroke="#dc2626" stroke-width="1" stroke-dasharray="2 2" opacity="0.6"></line>
					<text x={layout.x(breachIdx)} y="-4" text-anchor="middle" font-size="9" fill="#dc2626">breach</text>
				{/if}

				<!-- edges (real responding_to) -->
				{#each dag.edges as e (e.source + e.target)}
					{@const s = layout.pos.get(e.source)}
					{@const t = layout.pos.get(e.target)}
					{#if s && t}
						<line
							x1={s.x}
							y1={s.y}
							x2={t.x}
							y2={t.y}
							stroke={e.crossChannel ? '#f59e0b' : '#94a3b8'}
							stroke-width={e.crossChannel ? 0.8 : 0.5}
							opacity={e.crossChannel ? 0.5 : 0.12}
						></line>
					{/if}
				{/each}

				<!-- nodes -->
				{#each dag.nodes as n (n.id)}
					{@const p = layout.pos.get(n.id)}
					{#if p}
						<circle
							cx={p.x}
							cy={p.y}
							r="2.2"
							fill={color(n)}
							class="cursor-pointer"
							role="button"
							tabindex="-1"
							aria-label={`${n.agent} · ${n.channel}`}
							onclick={() => onSelect(n.roundIndex)}
							onkeydown={(e) => e.key === 'Enter' && onSelect(n.roundIndex)}
						>
							<title>{shortName(n.agent)} · {n.channel}
{n.content.slice(0, 90)}</title>
						</circle>
					{/if}
				{/each}
			</g>
		</svg>
	</div>
	<p class="px-2 pt-1 text-[10px] text-slate-400">
		Each dot = a message · edges = actual responding_to links · amber = reply that crosses channels
		(private→public). No heuristics.
	</p>
</div>
