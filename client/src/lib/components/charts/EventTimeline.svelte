<script lang="ts">
	import type {
		VisualizationData,
		VisualizationEvent,
		VisualizationMessage
	} from '$lib/types/types';
	import { roundTick } from '$lib/constants';
	import { topicColor } from '$lib/topicColors';

	let {
		data,
		highlightWords = [],
		hoveredTopic = null,
		selectedRoundIndex = null,
		selectedEventId = null,
		onSelectEvent
	}: {
		data: VisualizationData;
		/** words (from the word cloud) whose events get highlighted */
		highlightWords?: string[];
		/** topic highlighted by the global legend (dim other-topic cells). */
		hoveredTopic?: number | null;
		/** round highlighted from the river (mirror the selected-round band). */
		selectedRoundIndex?: number | null;
		selectedEventId?: string | null;
		onSelectEvent?: (event: VisualizationEvent) => void;
	} = $props();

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
	const MARGIN = { top: 16, right: 14, bottom: 48, left: 88 };
	const ROWS_PER_CHANNEL = 5;

	const events = $derived<VisualizationEvent[]>(
		[...(data.events ?? [])].sort((a, b) => {
			const r = a.round - b.round;
			if (r !== 0) return r;
			const c = eventChannelOrder.indexOf(a.channel) - eventChannelOrder.indexOf(b.channel);
			return c !== 0 ? c : a.start.localeCompare(b.start);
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

	// full searchable text per event: its messages + description + outcome
	const eventTextById = $derived.by<Map<string, string>>(() => {
		const m = new Map<string, string>();
		for (const e of events) {
			const msg = e.messages.map((id) => messageById.get(id)?.message || '').join(' ');
			m.set(e.event_id, `${msg} ${e.description} ${e.outcome}`.toLowerCase());
		}
		return m;
	});

	// ── word-cloud highlight: an event lights up when a selected word appears in
	//    its text. Word-boundary + prefix, so "elena" also matches "elenamarquez". ──
	const highlightRegexes = $derived(
		highlightWords.map(
			(w) => new RegExp('\\b' + w.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
		)
	);
	const anyHighlight = $derived(highlightRegexes.length > 0);
	function isHighlighted(e: VisualizationEvent): boolean {
		if (!anyHighlight) return false;
		const text = eventTextById.get(e.event_id);
		return text ? highlightRegexes.some((re) => re.test(text)) : false;
	}

	// which round × channel cells carry any message (for the neutral grid)
	const activeCells = $derived.by<Set<string>>(() => {
		const s = new Set<string>();
		for (const round of data.rounds)
			for (const m of round.messages) if (m.channel) s.add(`${round.index}:${m.channel}`);
		return s;
	});
	function cellActive(roundIndex: number, channel: string): boolean {
		return activeCells.has(`${roundIndex}:${eventToMessageChannel[channel] ?? channel}`);
	}

	// dominant topic per (round × channel) cell — same as "Dominant topic · channel × round"
	const messageTopic = $derived<Record<string, number>>(data.topics?.message_topic ?? {});
	const topicTint = (t: number) => topicColor(t, data.topics?.keywords?.[t]);
	const cellTopic = $derived.by<Map<string, number>>(() => {
		const m = new Map<string, number>();
		for (const round of data.rounds) {
			for (const channel of eventChannelOrder) {
				const mch = eventToMessageChannel[channel] ?? channel;
				const counts = new Map<number, number>();
				for (const msg of round.messages) {
					if (msg.channel !== mch || !msg.message_id) continue;
					const t = messageTopic[msg.message_id];
					if (t === undefined) continue;
					counts.set(t, (counts.get(t) ?? 0) + 1);
				}
				let best = -1;
				let max = 0;
				for (const [t, c] of counts) if (c > max) ((max = c), (best = t));
				m.set(`${round.index}:${channel}`, best);
			}
		}
		return m;
	});

	// per-round time extents over its events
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

	// ── layout ──────────────────────────────────────────────────────────────────
	let cw = $state(0),
		chH = $state(0);
	const width = $derived(Math.max(cw || 640, 360));
	const height = $derived(Math.max(chH || 320, 240));
	const innerWidth = $derived(Math.max(1, width - MARGIN.left - MARGIN.right));
	const innerHeight = $derived(Math.max(1, height - MARGIN.top - MARGIN.bottom));
	const roundWidth = $derived(innerWidth / Math.max(1, data.rounds.length));
	const channelBandHeight = $derived(innerHeight / eventChannelOrder.length);
	const barGap = $derived(Math.min(3, Math.max(1.5, channelBandHeight * 0.025)));
	const rowSlotHeight = $derived(
		Math.max(1, (channelBandHeight - barGap * (ROWS_PER_CHANNEL + 1)) / ROWS_PER_CHANNEL)
	);
	const rectHeight = $derived(Math.max(5, rowSlotHeight));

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
				MARGIN.top + channelIndex * channelBandHeight + barGap + rowIndex * (rowSlotHeight + barGap);
			out.push({ e, x, y, w });
		}
		return out;
	});

	function selectEvent(e: VisualizationEvent): void {
		onSelectEvent?.(e);
	}

	// hover tooltip: event summary near the cursor
	let containerEl: HTMLDivElement | undefined;
	let tip = $state<{ e: VisualizationEvent; x: number; y: number } | null>(null);
	function showTip(ev: MouseEvent, e: VisualizationEvent): void {
		if (!containerEl) return;
		const r = containerEl.getBoundingClientRect();
		tip = { e, x: ev.clientX - r.left, y: ev.clientY - r.top };
	}
	function eventTime(e: VisualizationEvent): string {
		const s = (e.start || '').slice(11, 16);
		const end = (e.end || '').slice(11, 16);
		return end && end !== s ? `${s}–${end}` : s;
	}
</script>

<div class="flex h-full min-h-0 flex-col">
	<div
		class="relative min-h-0 flex-1"
		bind:this={containerEl}
		bind:clientWidth={cw}
		bind:clientHeight={chH}
	>
		{#if crisisRoundIndex > 0}
			<div
				class="pointer-events-none absolute z-[2] text-[11px] font-bold tracking-wide text-[#b42318] uppercase"
				style={`top:0; left:${(((MARGIN.left + crisisRoundIndex * roundWidth) + (innerWidth - crisisRoundIndex * roundWidth) / 2) / width) * 100}%; transform:translateX(-50%)`}
			>
				crisis day
			</div>
		{/if}

		<svg
			class="block h-full w-full"
			viewBox={`0 0 ${width} ${height}`}
			role="img"
			aria-label="Events over time by channel"
		>
			<!-- neutral (colorless) activity grid -->
			{#each eventChannelOrder as channel, channelIndex (channel)}
				{@const y = MARGIN.top + channelIndex * channelBandHeight}
				{#each data.rounds as round, roundIndex (roundIndex)}
					{@const t = cellTopic.get(`${round.index}:${channel}`) ?? -1}
					<rect
						x={MARGIN.left + roundIndex * roundWidth}
						{y}
						width={roundWidth}
						height={channelBandHeight}
						fill={t >= 0 ? topicTint(t) : '#64748b'}
						opacity={t < 0
							? cellActive(round.index, channel)
								? 0.06
								: 0
							: hoveredTopic === null
								? 0.4
								: hoveredTopic === t
									? 0.62
									: 0.05}
					></rect>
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
					stroke="#cbd5e1"
					stroke-width="1.4"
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
					stroke={roundIndex === 0 ? '#94a3b8' : '#e2e8f0'}
					stroke-width={roundIndex === 0 ? 1.6 : 1}
				></line>
				<text
					x={x + roundWidth / 2}
					y={MARGIN.top + innerHeight + 12}
					text-anchor="middle"
					font-size="7"
					font-weight="600"
					fill="#334155"
				>
					<tspan x={x + roundWidth / 2}>R{roundIndex}</tspan>
					<tspan x={x + roundWidth / 2} dy="8"
						>{roundTick(round.timestamp, data.rounds[roundIndex - 1]?.timestamp)}</tspan
					>
				</text>
			{/each}
			<line
				x1={MARGIN.left + innerWidth}
				y1={MARGIN.top}
				x2={MARGIN.left + innerWidth}
				y2={MARGIN.top + innerHeight}
				stroke="#94a3b8"
				stroke-width="1.6"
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
					stroke-width="2.4"
				></line>
			{/if}

			<!-- events: single neutral bars, highlighted by the word-cloud filter -->
			{#each placed as p (p.e.event_id)}
				{@const hl = isHighlighted(p.e)}
				{@const sel = selectedEventId === p.e.event_id}
				<rect
					x={p.x}
					y={p.y}
					width={p.w}
					height={rectHeight}
					rx="3"
					fill={hl ? '#2563eb' : '#94a3b8'}
					opacity={anyHighlight && !hl ? 0.22 : 0.9}
					class="cursor-pointer"
					style={`stroke:${sel ? '#0f172a' : 'rgba(255,255,255,0.9)'}; stroke-width:${sel ? 2.6 : 1}`}
					role="button"
					tabindex="0"
					aria-label={p.e.description}
					onclick={() => selectEvent(p.e)}
					onkeydown={(ev) => ev.key === 'Enter' && selectEvent(p.e)}
					onmousemove={(ev) => showTip(ev, p.e)}
					onmouseleave={() => (tip = null)}
				></rect>
			{/each}

			<!-- selected-round band (mirrors the river's black rectangle) -->
			{#if selectedRoundIndex !== null && selectedRoundIndex >= 0 && selectedRoundIndex < data.rounds.length}
				<rect
					x={MARGIN.left + selectedRoundIndex * roundWidth}
					y={MARGIN.top}
					width={roundWidth}
					height={innerHeight}
					fill="#0f172a"
					fill-opacity="0.05"
					stroke="#0f172a"
					stroke-opacity="0.6"
					stroke-width="1.5"
					rx="2"
					pointer-events="none"
				></rect>
			{/if}
		</svg>

		{#if tip}
			<div
				class="pointer-events-none absolute z-10 w-72 overflow-hidden rounded-xl border border-slate-200/80 bg-white/95 text-[11px] leading-snug text-slate-700 shadow-xl ring-1 ring-black/5 backdrop-blur-sm"
				style={`top:${tip.y}px; left:${tip.x}px; transform: translate(${tip.x > cw * 0.6 ? 'calc(-100% - 14px)' : '14px'}, calc(-100% - 14px))`}
			>
				<div class="flex items-center gap-2 border-b border-slate-100 bg-slate-50/70 px-3 py-1.5">
					<span
						class="rounded-full bg-slate-200/70 px-2 py-0.5 text-[9.5px] font-semibold tracking-wide text-slate-600 uppercase"
					>
						{eventChannelLabels[tip.e.channel] ?? tip.e.channel}
					</span>
					<span class="text-[10px] font-medium text-slate-400">
						{roundLabel(data.rounds[tip.e.round]?.timestamp ?? '')}{eventTime(tip.e)
							? ` · ${eventTime(tip.e)}`
							: ''}
					</span>
				</div>
				<div class="px-3 py-2">
					<p class="font-semibold text-slate-900">{tip.e.description}</p>
					{#if tip.e.outcome}
						<p class="mt-2 border-l-2 border-blue-400 pl-2 text-slate-600">{tip.e.outcome}</p>
					{/if}
					{#if tip.e.actors?.length}
						<div class="mt-2 flex flex-wrap gap-1">
							{#each tip.e.actors as actor (actor)}
								<span class="rounded bg-slate-100 px-1.5 py-0.5 text-[9.5px] text-slate-500"
									>{actor}</span
								>
							{/each}
						</div>
					{/if}
				</div>
			</div>
		{/if}
	</div>
</div>
