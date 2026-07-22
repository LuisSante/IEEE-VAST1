<script lang="ts">
	import type { VisualizationRound, VisualizationTopics } from '$lib/types/types';
	import { topicColor } from '$lib/topicColors';

	let {
		round,
		topics = undefined,
		selectedChannel = null,
		selectedWords = [],
		onToggleWord = undefined,
		max = 50
	}: {
		round: VisualizationRound;
		topics?: VisualizationTopics;
		selectedChannel?: string | null;
		/** words currently used as the event-highlight filter */
		selectedWords?: string[];
		onToggleWord?: (word: string) => void;
		max?: number;
	} = $props();

	const selectedSet = $derived(new Set(selectedWords));

	// common English stopwords (+ contraction fragments left after tokenizing)
	const STOPWORDS = new Set([
		'the', 'a', 'an', 'and', 'or', 'but', 'if', 'then', 'else', 'when', 'while', 'of', 'to',
		'in', 'on', 'at', 'by', 'for', 'with', 'about', 'against', 'between', 'into', 'through',
		'during', 'before', 'after', 'above', 'below', 'from', 'up', 'down', 'out', 'off', 'over',
		'under', 'again', 'further', 'once', 'here', 'there', 'all', 'any', 'both', 'each', 'few',
		'more', 'most', 'other', 'some', 'such', 'no', 'nor', 'not', 'only', 'own', 'same', 'so',
		'than', 'too', 'very', 'can', 'will', 'just', 'should', 'now', 'is', 'am', 'are', 'was',
		'were', 'be', 'been', 'being', 'have', 'has', 'had', 'having', 'do', 'does', 'did', 'doing',
		'would', 'could', 'shall', 'may', 'might', 'must', 'this', 'that', 'these', 'those', 'i',
		'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her', 'us', 'them', 'my', 'your',
		'his', 'its', 'our', 'their', 'mine', 'yours', 'hers', 'ours', 'theirs', 'myself',
		'yourself', 'himself', 'herself', 'itself', 'ourselves', 'themselves', 'what', 'which',
		'who', 'whom', 'whose', 'where', 'why', 'how', 'as', 'because', 'until', 'about', 'get',
		'got', 'let', 'im', 'ive', 'id', 'ill', 'youre', 'were', 'weve', 'well', 'dont', 'doesnt',
		'didnt', 'cant', 'wont', 'isnt', 'arent', 'wasnt', 'werent', 'hasnt', 'havent', 'hadnt',
		'thats', 'theres', 'heres', 'whats', 'its', 'were', 're', 've', 'll', 'st', 'nd', 'rd',
		'th', 'am', 'pm', 'need', 'want', 'make', 'made', 'go', 'going', 'one', 'two', 'also'
	]);

	type Word = { word: string; count: number };

	// single pass: word frequencies + per-word topic votes (a word's topic = the
	// dominant topic of the messages it appears in, via message_topic)
	const analysis = $derived.by<{ words: Word[]; wordTopic: Map<string, number> }>(() => {
		const counts = new Map<string, number>();
		const votes = new Map<string, Map<number, number>>();
		const messageTopic = topics?.message_topic ?? {};
		for (const m of round.messages) {
			if (selectedChannel && m.channel !== selectedChannel) continue;
			const topic = m.message_id != null ? messageTopic[m.message_id] : undefined;
			const text = (m.message || '').toLowerCase();
			// split on anything that isn't a letter, so contractions/possessives
			// break apart ("let's" → "let" + "s", both dropped)
			for (const w of text.split(/[^a-z]+/)) {
				if (w.length < 3 || STOPWORDS.has(w)) continue;
				counts.set(w, (counts.get(w) ?? 0) + 1);
				if (topic !== undefined) {
					let tv = votes.get(w);
					if (!tv) votes.set(w, (tv = new Map()));
					tv.set(topic, (tv.get(topic) ?? 0) + 1);
				}
			}
		}
		const wordTopic = new Map<string, number>();
		for (const [w, tv] of votes) {
			let best = -1;
			let bestC = 0;
			for (const [t, c] of tv) if (c > bestC) ((bestC = c), (best = t));
			if (best >= 0) wordTopic.set(w, best);
		}
		const words = [...counts.entries()]
			.map(([word, count]) => ({ word, count }))
			.sort((a, b) => b.count - a.count || a.word.localeCompare(b.word))
			.slice(0, max);
		return { words, wordTopic };
	});

	const words = $derived(analysis.words);
	const maxCount = $derived(Math.max(1, ...words.map((w) => w.count)));
	const minCount = $derived(words.length ? words[words.length - 1].count : 1);

	// linear map count → [t in 0..1]
	function t(count: number): number {
		return (count - minCount) / Math.max(1, maxCount - minCount);
	}
	function fontSize(count: number): number {
		return 12 + t(count) * 22; // 12px … 34px
	}
	// color by the word's dominant topic; gray when its messages have no topic
	function color(word: string): string {
		const topic = analysis.wordTopic.get(word);
		return topic === undefined ? '#94a3b8' : topicColor(topic, topics?.keywords?.[topic]);
	}
</script>

<div
	class="flex h-full min-h-0 flex-wrap content-center items-baseline justify-center gap-x-2.5 gap-y-1 overflow-auto p-2"
>
	{#if words.length === 0}
		<p class="text-xs text-slate-400">no words this round</p>
	{:else}
		{#each words as w (w.word)}
			{@const on = selectedSet.has(w.word)}
			<button
				type="button"
				class="rounded leading-none font-semibold transition-opacity hover:opacity-100 {selectedSet.size &&
				!on
					? 'opacity-40'
					: ''} {on ? 'bg-slate-900/5 ring-1 ring-slate-400' : ''}"
				style="font-size:{fontSize(w.count)}px; color:{color(w.word)}; padding:0 2px"
				title={`${w.word} · ${w.count} — click to highlight events`}
				aria-pressed={on}
				onclick={() => onToggleWord?.(w.word)}
			>
				{w.word}
			</button>
		{/each}
	{/if}
</div>
