<script lang="ts">
	import type { CausalEvent, VisualizationTopics } from '$lib/types/types';
	import { topicColor } from '$lib/topicColors';

	let {
		events,
		topics,
		onSelect
	}: {
		events: CausalEvent[];
		topics: VisualizationTopics | undefined;
		onSelect: (roundIndex: number) => void;
	} = $props();

	const KIND = {
		signal: { color: '#64748b', label: 'signal' },
		decision: { color: '#f59e0b', label: 'decision' },
		enforcement: { color: '#7c3aed', label: 'enforcement' },
		leak: { color: '#dc2626', label: 'leak' }
	} as const;

	function dotColor(e: CausalEvent): string {
		if (e.kind === 'enforcement' && /silence/.test(e.title)) return '#dc2626';
		return KIND[e.kind].color;
	}
	function shortName(id: string): string {
		return (id || '').replace(/_agent$/, '');
	}
	function topicLabel(t: number): string {
		const label = topics?.labels[t];
		return label ? `T${t}: ${label}` : `T${t}`;
	}
	function isSilence(e: CausalEvent): boolean {
		return e.kind === 'enforcement' && /silence/.test(e.title);
	}
</script>

<div class="flex h-full min-h-0 flex-col overflow-auto px-2 py-1">
	<p class="mb-2 text-[10px] text-slate-400">
		Auto-detected events (signals + topic). Red = critical path that let the embargo slip.
	</p>
	<ol class="relative ml-2 border-l border-slate-200 pl-4">
		{#each events as e, i (e.id)}
			<li class="relative mb-3">
				<span
					class="absolute -left-[22px] top-1 h-3 w-3 rounded-full border-2 border-white"
					style={`background:${dotColor(e)}`}
				></span>
				<button
					onclick={() => onSelect(e.round_index)}
					class={`w-full rounded-md border p-2 text-left transition-colors hover:bg-slate-50 ${
						e.embargo_critical ? 'border-l-2 border-l-red-500 border-slate-200' : 'border-slate-200'
					}`}
				>
					<div class="flex items-center justify-between gap-2">
						<span
							class="text-[12px] font-semibold"
							style={`color:${e.kind === 'leak' ? '#dc2626' : '#1e293b'}`}>{e.title}</span
						>
						<span class="shrink-0 font-mono text-[10px] text-slate-400">{e.timestamp.slice(5, 16)}</span>
					</div>
					<div class="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-500">
						<span class="font-medium text-slate-700">{shortName(e.actor)}</span>
						<span class="rounded-sm bg-slate-100 px-1 font-medium" style={`color:${dotColor(e)}`}
							>{KIND[e.kind].label}</span
						>
						<span class="font-mono">{e.channel}</span>
						<span class="inline-flex items-center gap-1">
							<span class="h-2 w-2 rounded-sm" style={`background:${topicColor(e.topic, topics?.keywords[e.topic])}`}
							></span>{topicLabel(e.topic)}
						</span>
					</div>
					{#if e.detail}
						<p class="mt-1 line-clamp-2 text-[11px] leading-snug text-slate-500">"{e.detail}…"</p>
					{/if}
				</button>

				{#if isSilence(e) && i < events.length - 1}
					<div class="mt-2 flex items-center gap-2 rounded-md border border-dashed border-red-300 bg-red-50 px-2 py-1 text-[10px] text-red-600">
						<span>⚠</span>
						<span>The compliance control goes silent — no guardrail until the breach.</span>
					</div>
				{/if}
			</li>
		{/each}
	</ol>
</div>
