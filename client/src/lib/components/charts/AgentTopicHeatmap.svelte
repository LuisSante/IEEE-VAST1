<script lang="ts">
	import type { VisualizationTopics } from '$lib/types/types';

	let {
		topics,
		influence = null
	}: { topics: VisualizationTopics; influence?: number[][] | null } = $props();

	const inf = $derived(influence ?? topics.influence);

	function shortName(id: string): string {
		return id.replace(/_agent$/, '');
	}
	function isLeak(t: number): boolean {
		return /merger|release|press/.test(topics.keywords[t]?.join(' ') || '');
	}

	// column sums → share of each topic per agent (who "owns" the topic)
	const colSums = $derived(
		topics.labels.map((_, t) => topics.agents.reduce((s, _a, ai) => s + inf[ai][t], 0))
	);
	const rows = $derived(
		topics.agents
			.map((id, ai) => ({ id, ai, total: inf[ai].reduce((s, v) => s + v, 0) }))
			.sort((a, b) => b.total - a.total)
	);

	function share(ai: number, t: number): number {
		return colSums[t] > 0 ? inf[ai][t] / colSums[t] : 0;
	}
	// stronger intensity: even small shares are visible, big ones saturate
	function opacity(s: number): number {
		return Math.min(1, 0.1 + Math.pow(s, 0.75) * 1.55);
	}
	function cell(ai: number, t: number): { bg: string; text: string; pct: number } {
		const s = share(ai, t);
		const rgb = isLeak(t) ? '220,38,38' : '37,99,235';
		return {
			bg: `rgba(${rgb},${opacity(s).toFixed(3)})`,
			text: opacity(s) > 0.55 ? '#ffffff' : '#334155',
			pct: Math.round(s * 100)
		};
	}
	const legendGradient = $derived(
		`linear-gradient(to right, rgba(37,99,235,${opacity(0)}), rgba(37,99,235,${opacity(0.25)}), rgba(37,99,235,${opacity(0.55)}))`
	);
</script>

<div class="flex h-full min-h-0 flex-col overflow-auto p-1">
	<div
		class="grid flex-1 gap-0.5 text-[10px]"
		style={`grid-template-columns: 84px repeat(${topics.labels.length}, minmax(0,1fr));`}
	>
		<div></div>
		{#each topics.labels as label, t (t)}
			<div
				class="flex items-end justify-center px-0.5 pb-1 text-center leading-tight"
				class:font-semibold={isLeak(t)}
				style={`color:${isLeak(t) ? '#dc2626' : '#64748b'}`}
				title={topics.keywords[t]?.join(', ')}
			>
				T{t}: {label}
			</div>
		{/each}

		{#each rows as row (row.id)}
			<div class="flex items-center truncate pr-1 font-medium text-slate-700">
				{shortName(row.id)}
			</div>
			{#each topics.labels as _label, t (t)}
				{@const c = cell(row.ai, t)}
				<div
					class="flex items-center justify-center rounded-sm py-1.5 tabular-nums"
					style={`background:${c.bg};color:${c.text}`}
					title={`${shortName(row.id)} · T${t} ${topics.labels[t]}: ${c.pct}%`}
				>
					{c.pct > 3 ? c.pct + '%' : ''}
				</div>
			{/each}
		{/each}
	</div>

	<!-- colorbar legend -->
	<div class="mt-2 flex items-center gap-2 px-1 text-[10px] text-slate-500">
		<span class="whitespace-nowrap">% of topic per agent</span>
		<span>0%</span>
		<div class="h-2.5 flex-1 rounded" style={`background:${legendGradient}`}></div>
		<span>~55%</span>
		<span class="ml-2 inline-flex items-center gap-1 whitespace-nowrap">
			<span class="h-2 w-2 rounded-sm" style="background:rgba(220,38,38,0.9)"></span>leak
		</span>
	</div>
</div>
