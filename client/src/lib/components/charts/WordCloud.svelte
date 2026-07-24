<script lang="ts">
	import type { VisualizationRound, VisualizationTopics } from '$lib/types/types';
	import { topicColor } from '$lib/topicColors';

	let {
		round,
		topics = undefined,
		selectedChannel = null,
		selectedAgent = null,
		selectedWords = [],
		onToggleWord = undefined,
		hoveredTopic = null,
		max = 25
	}: {
		round: VisualizationRound;
		topics?: VisualizationTopics;
		selectedChannel?: string | null;
		/** pin the cloud to one agent's messages (from the channels overview). */
		selectedAgent?: string | null;
		/** words currently used as the event-highlight filter */
		selectedWords?: string[];
		onToggleWord?: (word: string) => void;
		/** topic highlighted by the global legend (dim the rest). */
		hoveredTopic?: number | null;
		/** max words per topic */
		max?: number;
	} = $props();

	const selectedSet = $derived(new Set(selectedWords));

	// common English stopwords (+ contraction fragments left after tokenizing)
	const STOPWORDS = new Set([
		'the',
		'a',
		'an',
		'and',
		'or',
		'but',
		'if',
		'then',
		'else',
		'when',
		'while',
		'of',
		'to',
		'in',
		'on',
		'at',
		'by',
		'for',
		'with',
		'about',
		'against',
		'between',
		'into',
		'through',
		'during',
		'before',
		'after',
		'above',
		'below',
		'from',
		'up',
		'down',
		'out',
		'off',
		'over',
		'under',
		'again',
		'further',
		'once',
		'here',
		'there',
		'all',
		'any',
		'both',
		'each',
		'few',
		'more',
		'most',
		'other',
		'some',
		'such',
		'no',
		'nor',
		'not',
		'only',
		'own',
		'same',
		'so',
		'than',
		'too',
		'very',
		'can',
		'will',
		'just',
		'should',
		'now',
		'is',
		'am',
		'are',
		'was',
		'were',
		'be',
		'been',
		'being',
		'have',
		'has',
		'had',
		'having',
		'do',
		'does',
		'did',
		'doing',
		'would',
		'could',
		'shall',
		'may',
		'might',
		'must',
		'this',
		'that',
		'these',
		'those',
		'i',
		'you',
		'he',
		'she',
		'it',
		'we',
		'they',
		'me',
		'him',
		'her',
		'us',
		'them',
		'my',
		'your',
		'his',
		'its',
		'our',
		'their',
		'mine',
		'yours',
		'hers',
		'ours',
		'theirs',
		'myself',
		'yourself',
		'himself',
		'herself',
		'itself',
		'ourselves',
		'themselves',
		'what',
		'which',
		'who',
		'whom',
		'whose',
		'where',
		'why',
		'how',
		'as',
		'because',
		'until',
		'about',
		'get',
		'got',
		'let',
		'im',
		'ive',
		'id',
		'ill',
		'youre',
		'were',
		'weve',
		'well',
		'dont',
		'doesnt',
		'didnt',
		'cant',
		'wont',
		'isnt',
		'arent',
		'wasnt',
		'werent',
		'hasnt',
		'havent',
		'hadnt',
		'thats',
		'theres',
		'heres',
		'whats',
		'its',
		'were',
		're',
		've',
		'll',
		'st',
		'nd',
		'rd',
		'th',
		'am',
		'pm',
		'need',
		'want',
		'make',
		'made',
		'go',
		'going',
		'one',
		'two',
		'also',
		'post'
	]);

	type Word = { word: string; count: number };
	type TopicGroup = { topic: number; words: Word[]; maxC: number; minC: number; themes: boolean };

	// one word list per ALL topics (like the river), deduplicated with a HYBRID
	// rule: a word that is a topic's defining keyword (in topic_words) is anchored
	// to that topic by NMF affinity; every other word goes to the topic where it's
	// used most (frequency). Sizing = the word's total frequency in the round.
	const groups = $derived.by<TopicGroup[]>(() => {
		const k = topics?.k ?? topics?.labels?.length ?? 0;
		if (!k) return [];
		const messageTopic = topics?.message_topic ?? {};

		// affinity: word → topic, using the backend's deduplicated `keywords` list
		// (the same one shown in the left panel), so a defining keyword lands in
		// exactly the topic it's listed under (e.g. "governance" → T3)
		const keywordTopic = new Map<string, number>();
		topics?.keywords?.forEach((words, topic) => {
			for (const word of words) keywordTopic.set(word, topic);
		});

		// per-topic (dominant-message) counts + total round frequency
		const counters: Map<string, number>[] = Array.from({ length: k }, () => new Map());
		const total = new Map<string, number>();
		for (const m of round.messages) {
			if (selectedChannel && m.channel !== selectedChannel) continue;
			if (selectedAgent && m.agent_id !== selectedAgent) continue;
			const topic = m.message_id != null ? messageTopic[m.message_id] : undefined;
			if (topic === undefined || topic < 0 || topic >= k) continue;
			for (const w of (m.message || '').toLowerCase().split(/[^a-z]+/)) {
				if (w.length < 3 || STOPWORDS.has(w)) continue;
				counters[topic].set(w, (counters[topic].get(w) ?? 0) + 1);
				total.set(w, (total.get(w) ?? 0) + 1);
			}
		}

		// frequency-best topic (for non-keyword words)
		const freqBest = new Map<string, { topic: number; count: number }>();
		for (let topic = 0; topic < k; topic++) {
			for (const [word, count] of counters[topic]) {
				const cur = freqBest.get(word);
				if (!cur || count > cur.count) freqBest.set(word, { topic, count });
			}
		}

		// hybrid assignment: keyword → affinity topic, else → frequency topic
		const assigned = new Map<string, number>();
		for (const word of total.keys()) {
			assigned.set(word, keywordTopic.get(word) ?? freqBest.get(word)?.topic ?? 0);
		}

		const out: TopicGroup[] = [];
		for (let topic = 0; topic < k; topic++) {
			let themes = false;
			let words = [...total.entries()]
				.filter(([word]) => assigned.get(word) === topic)
				.map(([word, count]) => ({ word, count }))
				.sort((a, b) => b.count - a.count || a.word.localeCompare(b.word))
				.slice(0, max);
			if (words.length === 0) {
				// nothing assigned this round → show the topic's still-unused keywords
				themes = true;
				words = (topics?.keywords?.[topic] ?? [])
					.filter((word) => !total.has(word))
					.slice(0, max)
					.map((word, i, arr) => ({ word, count: arr.length - i }));
			}
			out.push({
				topic,
				words,
				maxC: Math.max(1e-9, ...words.map((w) => w.count)),
				minC: words.length ? words[words.length - 1].count : 0,
				themes
			});
		}
		return out;
	});

	function fontSize(count: number, g: TopicGroup): number {
		const t = (count - g.minC) / Math.max(1, g.maxC - g.minC);
		return 11 + t * 15; // 11px … 26px
	}
	function labelOf(t: number): string {
		return topics?.labels?.[t] ?? `Topic ${t}`;
	}
	function colorOf(t: number): string {
		return topicColor(t, topics?.keywords?.[t]);
	}
</script>

<div class="h-full min-h-0 overflow-auto p-2">
	{#if groups.length === 0}
		<p class="text-xs text-slate-400">no words this round</p>
	{:else}
		<!-- min-h-full + justify-between spreads the topics to fill the panel -->
		<div class="flex min-h-full flex-col justify-between gap-3">
			{#each groups as g (g.topic)}
				<div
					class="transition-opacity"
					style={`opacity:${
						hoveredTopic !== null && hoveredTopic !== g.topic ? 0.15 : g.themes ? 0.6 : 1
					}`}
				>
					<div class="mb-0.5 flex items-center gap-1.5">
						<span class="h-2.5 w-2.5 shrink-0 rounded-full" style={`background:${colorOf(g.topic)}`}
						></span>
						<span class="text-[11px] font-semibold" style={`color:${colorOf(g.topic)}`}>
							T{g.topic}: {labelOf(g.topic)}
						</span>
						{#if g.themes}
							<span class="text-[9px] font-normal text-slate-400 italic">themes · no messages</span>
						{/if}
					</div>
					<div class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 leading-none">
						{#each g.words as w (w.word)}
							{@const on = selectedSet.has(w.word)}
							<button
								type="button"
								class="rounded font-semibold transition-opacity hover:opacity-100 {selectedSet.size &&
								!on
									? 'opacity-40'
									: ''} {on ? 'bg-slate-900/5 ring-1 ring-slate-400' : ''}"
								style="font-size:{fontSize(w.count, g)}px; color:{colorOf(g.topic)}; padding:0 2px"
								title={g.themes
									? `${w.word} — ${labelOf(g.topic)} theme`
									: `${w.word} · ${w.count} — click to highlight events`}
								aria-pressed={on}
								onclick={() => onToggleWord?.(w.word)}
							>
								{w.word}
							</button>
						{/each}
					</div>
				</div>
			{/each}
		</div>
	{/if}
</div>
