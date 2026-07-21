<script lang="ts">
	import type { Question2Markers, VisualizationDissonance } from '$lib/types/types';

	let {
		dissonance,
		rounds,
		selectedIndex,
		onSelect,
		markers = null,
		selectedAgent = null,
		onSelectCell,
		lang = 'es'
	}: {
		dissonance: VisualizationDissonance;
		rounds: Array<{ timestamp: string }>;
		selectedIndex: number;
		onSelect: (roundIndex: number) => void;
		/** optional annotations: crisis-day divider + release column (question2 view). */
		markers?: Question2Markers | null;
		/** optional cell-level selection (agent + round) instead of column-level. */
		selectedAgent?: string | null;
		onSelectCell?: (agent: string, roundIndex: number) => void;
		/** UI copy language — 'es' for the main dashboard, 'en' for the question2 view. */
		lang?: 'es' | 'en';
	} = $props();

	const T = $derived(
		lang === 'en'
			? {
					desc: 'Distance between what the agent thinks (internal_state) and what it posts (content). Deep red = more façade · method:',
					noData: 'no data',
					dissonance: 'dissonance',
					low: 'low',
					high: 'high façade',
					axisY: 'agent',
					axisX: 'round (day · crisis-day hour)'
				}
			: {
					desc: 'Distancia entre lo que el agente piensa (internal_state) y lo que publica (content). Rojo intenso = más fachada · método:',
					noData: 'sin dato',
					dissonance: 'disonancia',
					low: 'baja',
					high: 'alta fachada',
					axisY: 'agente',
					axisX: 'round (día · hora del día de crisis)'
				}
	);

	function shortName(id: string): string {
		return id.replace(/_agent$/, '');
	}

	// rows sorted by mean dissonance (most "façade" agents on top)
	const rows = $derived(
		dissonance.agents
			.map((id, ai) => {
				const vals = dissonance.matrix[ai].filter((v) => v >= 0);
				const mean = vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : -1;
				return { id, ai, mean };
			})
			.sort((a, b) => b.mean - a.mean)
	);

	function cell(ai: number, ri: number): { bg: string; title: string } {
		const v = dissonance.matrix[ai][ri];
		if (v < 0) return { bg: '#f8fafc', title: T.noData };
		// intensity boosted so mid values are visible
		const op = Math.min(1, 0.08 + v * 1.5);
		return { bg: `rgba(220,38,38,${op.toFixed(3)})`, title: `${Math.round(v * 100)}% ${T.dissonance}` };
	}
	function roundLabel(ri: number): string {
		const t = rounds[ri]?.timestamp ?? '';
		return t.startsWith('2046-06-05') ? t.slice(11, 13) + 'h' : t.slice(5, 10);
	}
	function isRelease(ri: number): boolean {
		return markers?.release_round === ri;
	}
	function dividerClass(ri: number): string {
		return markers && ri === markers.crisis_start ? 'border-l-2 border-slate-300' : '';
	}
	function cellRing(rowId: string, ri: number): string {
		if (selectedAgent) {
			return selectedAgent === rowId && selectedIndex === ri ? 'ring-2 ring-slate-900' : '';
		}
		return selectedIndex === ri ? 'ring-1 ring-slate-900' : '';
	}
	function pick(rowId: string, ri: number): void {
		if (onSelectCell) onSelectCell(rowId, ri);
		else onSelect(ri);
	}
</script>

<div class="flex h-full min-h-0 flex-col overflow-auto p-1">
	<p class="mb-1 px-1 text-[10px] text-slate-400">
		{T.desc} {dissonance.method}
	</p>
	<div
		class="grid flex-1 gap-px text-[9px]"
		style={`grid-template-columns: 64px repeat(${rounds.length}, minmax(0,1fr));`}
	>
		<!-- header: y-axis title in the corner + round labels (sparse; crisis-day + release always visible) -->
		<div class="flex items-end pb-0.5 text-[9px] font-semibold tracking-wide text-slate-400 uppercase">
			{T.axisY}
		</div>
		{#each rounds as _r, ri (ri)}
			<div
				class="flex items-end justify-center pb-0.5 {isRelease(ri)
					? 'font-bold text-red-600'
					: 'text-slate-400'} {dividerClass(ri)}"
				style="writing-mode:vertical-rl"
			>
				{ri % 2 === 0 || isRelease(ri) || (markers && ri >= markers.crisis_start)
					? roundLabel(ri)
					: ''}
			</div>
		{/each}

		{#each rows as row (row.id)}
			<div class="flex items-center truncate pr-1 text-[10px] font-medium text-slate-700">
				{shortName(row.id)}
			</div>
			{#each rounds as _r, ri (ri)}
				{@const c = cell(row.ai, ri)}
				<button
					class="h-full min-h-[16px] rounded-[2px] {cellRing(row.id, ri)} {dividerClass(ri)}"
					style={`background:${c.bg}`}
					title={`${shortName(row.id)} · ${roundLabel(ri)}: ${c.title}`}
					onclick={() => pick(row.id, ri)}
					aria-label={`${row.id} round ${ri}`}
				></button>
			{/each}
		{/each}
	</div>

	<!-- x-axis title, centered over the round columns (65px = label gutter) -->
	<div
		class="mt-1 flex justify-center text-[9px] font-semibold tracking-wide text-slate-400 uppercase"
		style="margin-left:65px"
	>
		{T.axisX}
	</div>

	<div class="mt-2 flex items-center gap-2 px-1 text-[10px] text-slate-500">
		<span>{T.low}</span>
		<div
			class="h-2.5 flex-1 rounded"
			style="background:linear-gradient(to right, rgba(220,38,38,0.08), rgba(220,38,38,0.55), rgba(220,38,38,1))"
		></div>
		<span>{T.high}</span>
	</div>
</div>
