<script lang="ts">
	import type { VisualizationRound, VisualizationTopics } from '$lib/types/types';
	import { topicColor } from '$lib/topicColors';

	let {
		rounds,
		agents,
		topics,
		selectedIndex,
		onSelect
	}: {
		rounds: VisualizationRound[];
		agents: string[];
		topics: VisualizationTopics;
		selectedIndex: number;
		onSelect: (roundIndex: number) => void;
	} = $props();

	function shortName(id: string): string {
		return id.replace(/_agent$/, '');
	}
	const messageTopic = $derived<Record<string, number>>(topics.message_topic ?? {});
	const color = (t: number) => topicColor(t, topics.keywords?.[t]);

	// matrix[agentIndex][roundIndex] = the agent's most frequent dominant topic
	// that round (via message_topic), or -1 when it has no scored message.
	const matrix = $derived.by(() =>
		agents.map((agent) =>
			rounds.map((round) => {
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

	// keep agent order stable (matches the color map elsewhere)
	const rows = $derived(agents.map((id, ai) => ({ id, ai })));

	function roundLabel(ri: number): string {
		const t = rounds[ri]?.timestamp ?? '';
		return t.startsWith('2046-06-05') ? t.slice(11, 13) + 'h' : t.slice(5, 10);
	}
	function isCrisisDay(ri: number): boolean {
		return (rounds[ri]?.timestamp ?? '').startsWith('2046-06-05');
	}
</script>

<div class="flex h-full min-h-0 flex-col overflow-auto p-1">
	<!-- topic legend -->
	<div class="mb-1 flex flex-wrap gap-x-2 gap-y-0.5 px-1 text-[9px] text-slate-500">
		{#each topics.labels as label, t (t)}
			<span class="inline-flex items-center gap-1">
				<span class="h-2 w-2 rounded-sm" style={`background:${color(t)}`}></span>
				T{t}
			</span>
		{/each}
		<span class="text-slate-400">· cell = agent's dominant topic that round</span>
	</div>

	<div
		class="grid flex-1 gap-px text-[9px]"
		style={`grid-template-columns: 64px repeat(${rounds.length}, minmax(0,1fr));`}
	>
		<div class="flex items-end pb-0.5 text-[9px] font-semibold tracking-wide text-slate-400 uppercase">
			agent
		</div>
		{#each rounds as _r, ri (ri)}
			<div class="flex items-end justify-center pb-0.5 text-slate-400" style="writing-mode:vertical-rl">
				{ri % 2 === 0 || isCrisisDay(ri) ? roundLabel(ri) : ''}
			</div>
		{/each}

		{#each rows as row (row.id)}
			<div class="flex items-center truncate pr-1 text-[10px] font-medium text-slate-700">
				{shortName(row.id)}
			</div>
			{#each rounds as _r, ri (ri)}
				{@const t = matrix[row.ai][ri]}
				<button
					class="h-full min-h-[16px] rounded-[2px] {selectedIndex === ri ? 'ring-1 ring-slate-900' : ''}"
					style={`background:${t < 0 ? '#f8fafc' : color(t)}`}
					title={`${shortName(row.id)} · ${roundLabel(ri)}: ${t < 0 ? 'no messages' : `T${t} ${topics.labels[t]}`}`}
					onclick={() => onSelect(ri)}
					aria-label={`${row.id} round ${ri}`}
				></button>
			{/each}
		{/each}
	</div>
</div>
