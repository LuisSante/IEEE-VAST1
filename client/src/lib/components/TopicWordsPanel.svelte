<script lang="ts">
	import type { VisualizationTopics } from '$lib/types/types';
	import { LEAK_COLOR, topicColor, isLeakTopic } from '$lib/topicColors';

	let {
		topics,
		selectedKeyword = null,
		onSelectKeyword
	}: {
		topics: VisualizationTopics;
		selectedKeyword?: string | null;
		onSelectKeyword?: (word: string, topic: number) => void;
	} = $props();

	const WORDS_PER_TOPIC = 9;

	function bars(t: number): { word: string; pct: number }[] {
		const words = topics.topic_words[t] ?? [];
		const max = words.length ? words[0].weight : 1;
		return words
			.slice(0, WORDS_PER_TOPIC)
			.map((w) => ({ word: w.word, pct: max > 0 ? (w.weight / max) * 100 : 0 }));
	}
</script>

<div class="flex h-full min-h-0 flex-col overflow-auto pr-1">
	<div class="space-y-3">
		{#each topics.labels as label, t (t)}
			{@const color = topicColor(t, topics.keywords[t])}
			<div>
				<div class="mb-1 flex items-center gap-1.5">
					<span class="h-2.5 w-2.5 shrink-0 rounded-sm" style={`background:${color}`}></span>
					<span
						class="truncate text-[11px] font-semibold"
						style={`color:${isLeakTopic(topics.keywords[t]) ? LEAK_COLOR : '#334155'}`}
					>
						T{t}: {label}
					</span>
				</div>
				<div class="space-y-0.5 pl-1">
					{#each bars(t) as b (b.word)}
						{@const active = selectedKeyword === b.word}
						<button
							class="flex w-full items-center gap-1.5 rounded px-0.5 hover:bg-slate-100 {active
								? 'bg-slate-100 ring-1 ring-slate-300'
								: ''}"
							onclick={() => onSelectKeyword?.(b.word, t)}
							title={`highlight "${b.word}" in messages`}
						>
							<span
								class="w-16 shrink-0 truncate text-left font-mono text-[10px] {active
									? 'font-bold text-slate-900'
									: 'text-slate-600'}">{b.word}</span
							>
							<div class="h-2 flex-1 rounded-sm" style="background:#f1f5f9">
								<div class="h-full rounded-sm" style={`width:${b.pct}%;background:${color};opacity:0.8`}></div>
							</div>
						</button>
					{/each}
				</div>
			</div>
		{/each}
	</div>
</div>
