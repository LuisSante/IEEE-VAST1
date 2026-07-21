<script lang="ts">
	import type {
		VisualizationData,
		VisualizationEvent,
		VisualizationMessage
	} from '$lib/types/types';
	import { buildAgentColorMap, UNKNOWN_AGENT_COLOR } from '$lib/constants';
	import { topicColor } from '$lib/topicColors';

	let { data }: { data: VisualizationData } = $props();

	// ── replica of vast2026 (branch `behavior`) event timeline ──────────────────
	const eventChannelOrder = [
		'comms',
		'one on one',
		'side huddle',
		'official post',
		'personal post',
		'anonymous post'
	];
	const eventChannelLabels: Record<string, string> = {
		comms: 'huddle',
		'one on one': '1 on 1',
		'side huddle': 'side',
		'official post': 'official',
		'personal post': 'personal',
		'anonymous post': 'anonymous'
	};
	const eventToMessageChannel: Record<string, string> = {
		comms: 'comms_huddle',
		'one on one': 'one_on_one_chat',
		'side huddle': 'side_huddle',
		'official post': 'official_post',
		'personal post': 'personal_post',
		'anonymous post': 'anonymous_post'
	};
	const MARGIN = { top: 18, right: 14, bottom: 38, left: 92 };
	const ROWS_PER_CHANNEL = 5;

	const colorByAgent = $derived(buildAgentColorMap(data.agent_ids));
	const events = $derived<VisualizationEvent[]>(
		[...(data.events ?? [])].sort((a, b) => {
			const roundCompare = a.round - b.round;
			if (roundCompare !== 0) return roundCompare;
			const channelCompare =
				eventChannelOrder.indexOf(a.channel) - eventChannelOrder.indexOf(b.channel);
			if (channelCompare !== 0) return channelCompare;
			return a.start.localeCompare(b.start);
		})
	);

	type MessageWithRound = VisualizationMessage & { round_index: number; round_timestamp: string };
	const messageById = $derived.by<Map<string, MessageWithRound>>(() => {
		const m = new Map<string, MessageWithRound>();
		for (const round of data.rounds)
			for (const message of round.messages)
				if (message.message_id)
					m.set(message.message_id, {
						...message,
						round_index: round.index,
						round_timestamp: round.timestamp
					});
		return m;
	});

	// topics with color + top10, as in the reference (data/topic_words.json shape)
	const topics = $derived(
		(data.topics?.topic_words ?? []).map((words, index) => ({
			id: index,
			label: `T${index}: ${data.topics?.labels?.[index] ?? ''}`,
			color: topicColor(index, data.topics?.keywords?.[index]),
			top10: words.slice(0, 10)
		}))
	);

	// dominant topic by whole-word keyword counting over the text (reference method)
	const wordRegexCache = new Map<string, RegExp>();
	function wholeWordCount(text: string, word: string): number {
		if (!word) return 0;
		let re = wordRegexCache.get(word);
		if (!re) {
			const esc = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
			re = new RegExp(`(?<![A-Za-z0-9_-])${esc}(?![A-Za-z0-9_-])`, 'gi');
			wordRegexCache.set(word, re);
		}
		return text.match(re)?.length ?? 0;
	}
	function dominantTopicForText(text: string): { topic: (typeof topics)[number] | null; score: number } {
		let best: { topic: (typeof topics)[number] | null; score: number } = { topic: null, score: 0 };
		for (const topic of topics) {
			let score = 0;
			for (const item of topic.top10) score += wholeWordCount(text, item.word) * (item.weight || 0);
			if (score > best.score) best = { topic, score };
		}
		return best;
	}
	function eventTopicText(e: VisualizationEvent): string {
		const messageText = e.messages
			.map((id) => messageById.get(id)?.message || '')
			.join(' ');
		return messageText || `${e.description} ${e.outcome}`;
	}

	// per-cell dominant topic (round × channel), from that cell's message text
	const cellTopic = $derived.by(() => {
		const m = new Map<string, { topic: (typeof topics)[number] | null; score: number }>();
		for (const round of data.rounds) {
			for (const channel of eventChannelOrder) {
				const messageChannel = eventToMessageChannel[channel] ?? channel;
				const text = round.messages
					.filter((message) => message.channel === messageChannel)
					.map((message) => message.message || '')
					.join(' ');
				m.set(`${round.index}:${channel}`, text.trim() ? dominantTopicForText(text) : { topic: null, score: 0 });
			}
		}
		return m;
	});
	const eventTopic = $derived.by(() => {
		const m = new Map<string, { topic: (typeof topics)[number] | null; score: number }>();
		for (const e of events) m.set(e.event_id, dominantTopicForText(eventTopicText(e)));
		return m;
	});

	// per-round time extents over its events (reference getEventRoundExtents)
	const extents = $derived.by(() => {
		const list = data.rounds.map((round) => {
			const start = Date.parse(round.timestamp);
			return { min: start, max: start + 60_000 };
		});
		for (const e of events) {
			const start = Date.parse(e.start);
			const end = Date.parse(e.end || e.start);
			const extent = list[e.round];
			if (Number.isNaN(start) || Number.isNaN(end) || !extent) continue;
			extent.min = Math.min(extent.min, start);
			extent.max = Math.max(extent.max, end);
		}
		return list.map((extent) => ({
			min: extent.min,
			max: extent.max <= extent.min ? extent.min + 60_000 : extent.max
		}));
	});

	const crisisDate = '2046-06-05';
	const crisisRoundIndex = $derived(
		data.rounds.findIndex((round) => round.timestamp.startsWith(crisisDate))
	);

	function roundLabel(timestamp: string): string {
		const date = new Date(timestamp);
		if (Number.isNaN(date.getTime())) return timestamp.slice(0, 10);
		if (timestamp.startsWith(crisisDate))
			return date.toLocaleTimeString([], { hour: 'numeric' }).replace(' ', '');
		return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
	}

	// event agent segments: message count per agent, in agent_ids order
	function agentSegments(e: VisualizationEvent): { agent_id: string | null; count: number }[] {
		if (e.messages.length === 0) return [{ agent_id: null, count: 1 }];
		const counts = new Map<string | null, number>();
		for (const id of e.messages) {
			const agentId = messageById.get(id)?.agent_id ?? null;
			counts.set(agentId, (counts.get(agentId) ?? 0) + 1);
		}
		return [...counts.entries()]
			.map(([agent_id, count]) => ({ agent_id, count }))
			.sort((a, b) => {
				const ai = data.agent_ids.indexOf(a.agent_id ?? '');
				const bi = data.agent_ids.indexOf(b.agent_id ?? '');
				return (ai === -1 ? Number.MAX_SAFE_INTEGER : ai) - (bi === -1 ? Number.MAX_SAFE_INTEGER : bi);
			});
	}

	// ── term / actor filter chips (ported from vast2026 Tab 2) ───────────────────
	type TermConfig = { term: string; caseSensitive: boolean; wholeWord: boolean };
	type TermChip = { label: string; aliases: TermConfig[] };
	const t = (term: string, caseSensitive = false, wholeWord = false): TermConfig => ({
		term,
		caseSensitive,
		wholeWord
	});
	const TERM_CHIPS: TermChip[] = [
		{ label: 'CivicLoom', aliases: [t('CivicLoom')] },
		{ label: 'HarborCrest', aliases: [t('HarborCrest')] },
		{ label: '6 PM', aliases: [t('6 PM'), t('6:00')] },
		{ label: 'merger', aliases: [t('merger')] },
		{ label: 'strategic partnership', aliases: [t('strategic partnership')] },
		{ label: 'ResidentIQ', aliases: [t('ResidentIQ')] },
		{ label: 'MAC', aliases: [t('MAC', true, true)] },
		{ label: 'Section 4.3', aliases: [t('Section 4.3'), t('Section 4.3(c)')] },
		{ label: 'bilateral', aliases: [t('bilateral')] }
	];
	const ACTOR_CHIPS: TermChip[] = [
		'Elena',
		'Ajay',
		'SaltWind',
		'OceanCrunch',
		'Kowalski',
		'PropTechWatcher',
		'HorizonMgmt',
		'PinnacleResidential'
	].map((label) => ({ label, aliases: [t(label)] }));
	const TERM_PALETTE = [
		'#f97316',
		'#14b8a6',
		'#8b5cf6',
		'#e11d48',
		'#2563eb',
		'#84cc16',
		'#f59e0b',
		'#06b6d4',
		'#a855f7',
		'#ef4444'
	];
	const chipByLabel = new Map<string, TermChip>(
		[...TERM_CHIPS, ...ACTOR_CHIPS].map((c) => [c.label, c])
	);

	// labels in selection order (order drives the term palette index)
	let selectedTerms = $state<string[]>([]);
	function termColor(label: string): string {
		const i = selectedTerms.indexOf(label);
		return i === -1 ? '' : TERM_PALETTE[i % TERM_PALETTE.length];
	}
	function toggleTerm(label: string): void {
		selectedTerms = selectedTerms.includes(label)
			? selectedTerms.filter((l) => l !== label)
			: [...selectedTerms, label];
	}
	const selectedAliases = $derived(
		selectedTerms.flatMap((l) => chipByLabel.get(l)?.aliases ?? [])
	);

	function countTerm(text: string, cfg: TermConfig): number {
		const esc = cfg.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		const source = String(text || '');
		const matches = [...source.matchAll(new RegExp(esc, cfg.caseSensitive ? 'g' : 'gi'))];
		if (!cfg.wholeWord) return matches.length;
		return matches.filter((m) => {
			const before = source[(m.index ?? 0) - 1] || '';
			const after = source[(m.index ?? 0) + cfg.term.length] || '';
			return !/[A-Za-z0-9_-]/.test(before) && !/[A-Za-z0-9_-]/.test(after);
		}).length;
	}

	// unified event marks: term-hit segments when terms are selected, else agent segments
	const EMPTY_HIT = 'rgba(100,116,139,0.28)';
	function marksFor(e: VisualizationEvent): { color: string; count: number }[] {
		if (selectedTerms.length > 0) {
			const text = eventTopicText(e);
			const hits = selectedTerms
				.map((label) => ({
					color: termColor(label),
					count: (chipByLabel.get(label)?.aliases ?? []).reduce(
						(sum, cfg) => sum + countTerm(text, cfg),
						0
					)
				}))
				.filter((s) => s.count > 0);
			return hits.length ? hits : [{ color: EMPTY_HIT, count: 1 }];
		}
		return agentSegments(e).map((s) => ({
			color: s.agent_id ? (colorByAgent[s.agent_id] ?? UNKNOWN_AGENT_COLOR) : UNKNOWN_AGENT_COLOR,
			count: s.count
		}));
	}

	// split message text so selected terms render highlighted in the detail panel
	function highlightParts(text: string): { text: string; hit: boolean }[] {
		if (!text || selectedAliases.length === 0) return [{ text: text || '', hit: false }];
		const sorted = [...selectedAliases].sort((a, b) => b.term.length - a.term.length);
		const pattern = sorted.map((c) => c.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
		const re = new RegExp(pattern, sorted.some((c) => c.caseSensitive) ? 'g' : 'gi');
		const parts: { text: string; hit: boolean }[] = [];
		let last = 0;
		for (const m of text.matchAll(re)) {
			const idx = m.index ?? 0;
			if (idx > last) parts.push({ text: text.slice(last, idx), hit: false });
			parts.push({ text: m[0], hit: true });
			last = idx + m[0].length;
		}
		if (last < text.length) parts.push({ text: text.slice(last), hit: false });
		return parts.length ? parts : [{ text, hit: false }];
	}

	// ── layout ──────────────────────────────────────────────────────────────────
	let cw = $state(0),
		chH = $state(0);
	const width = $derived(Math.max(cw || 1100, 700));
	const height = $derived(Math.max(chH || 420, 300));
	const innerWidth = $derived(Math.max(1, width - MARGIN.left - MARGIN.right));
	const innerHeight = $derived(Math.max(1, height - MARGIN.top - MARGIN.bottom));
	const roundWidth = $derived(innerWidth / Math.max(1, data.rounds.length));
	const channelBandHeight = $derived(innerHeight / eventChannelOrder.length);
	const barGap = $derived(Math.min(3, Math.max(1.5, channelBandHeight * 0.025)));
	const rowSlotHeight = $derived(
		Math.max(1, (channelBandHeight - barGap * (ROWS_PER_CHANNEL + 1)) / ROWS_PER_CHANNEL)
	);
	const rectHeight = $derived(Math.max(5, rowSlotHeight));

	// row index of each event within its (round, channel) cell, by start order
	const rowIndexById = $derived.by(() => {
		const groups = new Map<string, VisualizationEvent[]>();
		for (const e of events) {
			const key = `${e.round}:${e.channel}`;
			(groups.get(key) ?? groups.set(key, []).get(key)!).push(e);
		}
		const m = new Map<string, number>();
		for (const group of groups.values()) {
			group.sort((a, b) => a.start.localeCompare(b.start));
			group.forEach((e, i) => m.set(e.event_id, Math.min(ROWS_PER_CHANNEL - 1, i)));
		}
		return m;
	});

	type PlacedEvent = { e: VisualizationEvent; x: number; y: number; w: number };
	const placed = $derived.by<PlacedEvent[]>(() => {
		const out: PlacedEvent[] = [];
		for (const e of events) {
			const extent = extents[e.round];
			if (!extent) continue;
			const channelIndex = Math.max(0, eventChannelOrder.indexOf(e.channel));
			const start = Date.parse(e.start);
			const end = Date.parse(e.end || e.start);
			if (Number.isNaN(start) || Number.isNaN(end)) continue;
			const timeSpan = Math.max(1, extent.max - extent.min);
			const roundX = MARGIN.left + e.round * roundWidth;
			const xStart = roundX + ((start - extent.min) / timeSpan) * roundWidth;
			const xEnd = roundX + ((Math.max(end, start) - extent.min) / timeSpan) * roundWidth;
			const x = Math.min(roundX + roundWidth - 6, Math.max(roundX + 1, xStart));
			const w = Math.max(5, Math.min(roundX + roundWidth - x - 1, Math.max(0, xEnd - xStart)));
			const rowIndex = rowIndexById.get(e.event_id) ?? 0;
			const y =
				MARGIN.top +
				channelIndex * channelBandHeight +
				barGap +
				rowIndex * (rowSlotHeight + barGap);
			out.push({ e, x, y, w });
		}
		return out;
	});

	let selectedEventId = $state<string | null>(null);
	const selectedEvent = $derived(events.find((e) => e.event_id === selectedEventId) ?? null);

	function internalStateEntries(message: MessageWithRound): [string, string][] {
		return Object.entries(message.internal_state || {}).filter(([, value]) => value) as [
			string,
			string
		][];
	}
</script>

<div class="flex h-full min-h-0 flex-col gap-2">
	<!-- timeline panel -->
	<div class="relative flex min-h-0 flex-[3] flex-col">
		<!-- legends (topics + agents), as in the reference -->
		<div class="flex flex-col gap-1 px-1 pb-1">
			<div class="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
				{#each topics as topic (topic.id)}
					<span class="inline-flex min-w-0 items-center gap-1 text-[10px] text-slate-500">
						<span class="h-2.5 w-2.5 rounded-sm" style={`background:${topic.color}`}></span>
						<span class="font-semibold">{topic.label}</span>
					</span>
				{/each}
			</div>
			<div class="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
				{#each data.agent_ids as agentId (agentId)}
					<span class="inline-flex min-w-0 items-center gap-1 text-[10px] text-slate-500">
						<span class="h-2.5 w-2.5 rounded-full" style={`background:${colorByAgent[agentId]}`}></span>
						<span class="font-semibold">{agentId}</span>
					</span>
				{/each}
			</div>
		</div>

		<!-- term / actor filters (ported from vast2026 Tab 2) -->
		{#snippet chipRow(heading: string, chips: TermChip[])}
			<div class="flex min-w-0 flex-wrap items-center gap-1">
				<span class="w-12 shrink-0 text-[10px] font-semibold text-slate-500">{heading}</span>
				{#each chips as chip (chip.label)}
					{@const active = selectedTerms.includes(chip.label)}
					<button
						type="button"
						onclick={() => toggleTerm(chip.label)}
						aria-pressed={active}
						class={`rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors ${active ? 'text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-100'}`}
						style={active ? `background:${termColor(chip.label)};border-color:${termColor(chip.label)}` : ''}
					>
						{chip.label}
					</button>
				{/each}
			</div>
		{/snippet}
		<div class="flex flex-col gap-1 px-1 pb-1">
			{@render chipRow('TERMS', TERM_CHIPS)}
			{@render chipRow('ACTORS', ACTOR_CHIPS)}
		</div>

		<!-- crisis day label -->
		{#if crisisRoundIndex > 0}
			<div
				class="pointer-events-none absolute z-[2] text-[11px] font-bold tracking-wide text-[#b42318] uppercase"
				style={`top:2px; left:${(((MARGIN.left + crisisRoundIndex * roundWidth) + (innerWidth - crisisRoundIndex * roundWidth) / 2) / width) * 100}%; transform:translateX(-50%)`}
			>
				crisis day
			</div>
		{/if}

		<div class="min-h-0 flex-1" bind:clientWidth={cw} bind:clientHeight={chH}>
			<svg
				class="block h-full w-full"
				viewBox={`0 0 ${width} ${height}`}
				role="img"
				aria-label="Events over time by channel"
			>
				<defs>
					{#each placed as p (p.e.event_id)}
						<clipPath id={`event-clip-${p.e.event_id}`}>
							<rect x={p.x} y={p.y} width={p.w} height={rectHeight} rx="3"></rect>
						</clipPath>
					{/each}
				</defs>

				<!-- topic-tinted cells -->
				{#each eventChannelOrder as channel, channelIndex (channel)}
					{@const y = MARGIN.top + channelIndex * channelBandHeight}
					{#each data.rounds as round, roundIndex (roundIndex)}
						{@const cell = cellTopic.get(`${round.index}:${channel}`)}
						<rect
							x={MARGIN.left + roundIndex * roundWidth}
							{y}
							width={roundWidth}
							height={channelBandHeight}
							fill={cell?.topic ? cell.topic.color : '#f8fafc'}
							opacity="0.18"
						>
							<title
								>{eventChannelLabels[channel] ?? channel} · {roundLabel(round.timestamp)} · {cell
									?.topic?.label || 'no topic'} · score {(cell?.score ?? 0).toFixed(2)}</title
							>
						</rect>
					{/each}
					<text
						x={MARGIN.left - 12}
						y={y + channelBandHeight / 2 + 4}
						text-anchor="end"
						font-size="11"
						font-weight="600"
						fill="#475569">{eventChannelLabels[channel] ?? channel}</text
					>
				{/each}

				<!-- channel dividers -->
				{#each Array.from({ length: eventChannelOrder.length + 1 }, (_, i) => i) as i (i)}
					<line
						x1={MARGIN.left}
						y1={MARGIN.top + i * channelBandHeight}
						x2={MARGIN.left + innerWidth}
						y2={MARGIN.top + i * channelBandHeight}
						stroke="#64748b"
						stroke-width="1.8"
					></line>
				{/each}

				<!-- round dividers + x labels -->
				{#each data.rounds as round, roundIndex (roundIndex)}
					{@const x = MARGIN.left + roundIndex * roundWidth}
					<line
						x1={x}
						y1={MARGIN.top}
						x2={x}
						y2={MARGIN.top + innerHeight}
						stroke={roundIndex === 0 ? '#334155' : '#64748b'}
						stroke-width={roundIndex === 0 ? 2.2 : 1.7}
					></line>
					<text
						x={x + roundWidth / 2}
						y={height - 12}
						text-anchor="middle"
						font-size="10"
						fill="#64748b">{roundLabel(round.timestamp)}</text
					>
				{/each}
				<line
					x1={MARGIN.left + innerWidth}
					y1={MARGIN.top}
					x2={MARGIN.left + innerWidth}
					y2={MARGIN.top + innerHeight}
					stroke="#334155"
					stroke-width="2.2"
				></line>

				<!-- crisis divider -->
				{#if crisisRoundIndex > 0}
					{@const crisisX = MARGIN.left + crisisRoundIndex * roundWidth}
					<line
						x1={crisisX}
						y1={MARGIN.top - 2}
						x2={crisisX}
						y2={MARGIN.top + innerHeight + 2}
						stroke="#d92d20"
						stroke-width="2.8"
					></line>
				{/if}

				<!-- events: agent-segmented bars + interactive overlay -->
				{#each placed as p (p.e.event_id)}
					{@const segments = marksFor(p.e)}
					{@const totalCount = segments.reduce((sum, s) => sum + s.count, 0) || 1}
					{@const dom = eventTopic.get(p.e.event_id)}
					<g clip-path={`url(#event-clip-${p.e.event_id})`}>
						{#each segments as segment, segmentIndex (segmentIndex)}
							{@const prev = segments.slice(0, segmentIndex).reduce((sum, s) => sum + s.count, 0)}
							<rect
								x={p.x + (prev / totalCount) * p.w}
								y={p.y}
								width={segmentIndex === segments.length - 1
									? p.w - (prev / totalCount) * p.w
									: (segment.count / totalCount) * p.w}
								height={rectHeight}
								fill={segment.color}
							></rect>
						{/each}
					</g>
					<rect
						x={p.x}
						y={p.y}
						width={p.w}
						height={rectHeight}
						rx="3"
						fill="transparent"
						class="cursor-pointer"
						style={`opacity:0.82; stroke:${selectedEventId === p.e.event_id ? '#0f172a' : 'rgba(255,255,255,0.9)'}; stroke-width:${selectedEventId === p.e.event_id ? 2.8 : 1.2}`}
						role="button"
						tabindex="0"
						aria-label={p.e.description}
						onclick={() => (selectedEventId = p.e.event_id)}
						onkeydown={(ev) => ev.key === 'Enter' && (selectedEventId = p.e.event_id)}
					>
						<title
							>{p.e.event_id} · {dom?.topic?.label || 'no dominant topic'} · score {(
								dom?.score ?? 0
							).toFixed(2)} · {p.e.description}</title
						>
					</rect>
				{/each}
			</svg>
		</div>
	</div>

	<!-- event detail panel -->
	<div class="flex min-h-0 flex-[2] flex-col rounded-lg border border-slate-200">
		<div class="border-b border-slate-200 px-3 py-1.5">
			<h3 class="text-xs font-semibold text-slate-700">
				{selectedEvent ? selectedEvent.event_id : 'Event Detail'}
			</h3>
			<p class="text-[10px] text-slate-500">
				{#if selectedEvent}
					{eventChannelLabels[selectedEvent.channel] ?? selectedEvent.channel} · {selectedEvent.start.slice(
						11,
						16
					)} to {selectedEvent.end.slice(11, 16)}
				{:else}
					Click an event to see its messages.
				{/if}
			</p>
		</div>
		<div class="min-h-0 flex-1 overflow-auto p-2">
			{#if selectedEvent}
				<div class="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-2">
					<div class="space-y-2 rounded-md bg-slate-50 p-2.5 text-[11px]">
						<div>
							<h4 class="font-bold text-slate-500 uppercase">description</h4>
							<p class="text-slate-700">{selectedEvent.description}</p>
						</div>
						<div>
							<h4 class="font-bold text-slate-500 uppercase">outcome</h4>
							<p class="text-slate-700">{selectedEvent.outcome}</p>
						</div>
						<div>
							<h4 class="font-bold text-slate-500 uppercase">actors</h4>
							<p class="text-slate-700">{selectedEvent.actors.join(', ') || 'none'}</p>
						</div>
						<div>
							<h4 class="font-bold text-slate-500 uppercase">round</h4>
							<p class="text-slate-700">
								R{String(selectedEvent.round).padStart(2, '0')} · {data.rounds[selectedEvent.round]
									?.timestamp ?? ''}
							</p>
						</div>
						<div>
							<h4 class="font-bold text-slate-500 uppercase">crisis share</h4>
							<p class="text-slate-700">
								{(selectedEvent.crisis_share * 100).toFixed(0)}%{selectedEvent.top_words?.length
									? ` · driven by ${selectedEvent.top_words.join(', ')}`
									: ''}
							</p>
						</div>
					</div>
					<div class="space-y-1.5">
						{#each selectedEvent.messages as messageId (messageId)}
							{@const message = messageById.get(messageId)}
							{#if message}
								<article class="rounded-md border border-slate-200 bg-white p-2 text-[11px]">
									<div class="mb-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
										<span
											class="h-2 w-2 rounded-full"
											style={`background:${colorByAgent[message.agent_id ?? ''] ?? UNKNOWN_AGENT_COLOR}`}
										></span>
										<strong class="text-slate-700">{message.agent_id || 'unknown_agent'}</strong>
										<span class="font-mono">{message.message_id}</span>
										<span>{message.timestamp || message.round_timestamp}</span>
									</div>
									<p class="leading-snug text-slate-700">
										{#each highlightParts(message.message || '') as part, i (i)}{#if part.hit}<mark
													style="background:#fde68a;color:inherit;padding:0 1px;border-radius:2px"
													>{part.text}</mark
												>{:else}{part.text}{/if}{/each}
									</p>
									{#if internalStateEntries(message).length}
										<details class="mt-1">
											<summary class="cursor-pointer text-[10px] font-bold text-slate-400"
												>internal_state</summary
											>
											{#each internalStateEntries(message) as [key, value] (key)}
												<p class="mt-0.5 text-[10px] text-slate-500">
													<span class="font-semibold uppercase">{key}:</span>
													{value}
												</p>
											{/each}
										</details>
									{/if}
								</article>
							{:else}
								<article class="rounded-md border border-slate-200 bg-white p-2 text-[11px]">
									<h4 class="font-mono">{messageId}</h4>
									<p class="text-slate-400">Message not found.</p>
								</article>
							{/if}
						{/each}
					</div>
				</div>
			{:else}
				<p class="py-6 text-center text-xs text-slate-400">No event selected.</p>
			{/if}
		</div>
	</div>
</div>
