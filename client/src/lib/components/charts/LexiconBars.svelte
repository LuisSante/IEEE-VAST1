<script lang="ts">
	import { scaleBand } from 'd3-scale';
	import type { VisualizationData, VisualizationLexiconRound } from '$lib/types/types';
	import { roundTick } from '$lib/constants';
	import DownloadSvgButton from '$lib/components/ui/DownloadSvgButton.svelte';

	let roundsWrap = $state<HTMLDivElement>();
	let msgWrap = $state<HTMLDivElement>();

	let {
		data,
		selectedIndex,
		onSelect,
		selectedMessageId = null,
		onSelectMessage
	}: {
		data: VisualizationData;
		selectedIndex: number;
		onSelect: (index: number) => void;
		selectedMessageId?: string | null;
		onSelectMessage?: (id: string) => void;
	} = $props();

	const NORMAL = '#2563eb'; 
	const CRISIS = '#0f172a'; // black down = crisis language ((share/peak)^γ)
	const MARGIN = { top: 14, right: 12, bottom: 30, left: 44 };

	const gamma = 2;
	let rw = $state(0), rh = $state(0);
	let mw = $state(0), mh = $state(0);

	type Item = {
		key: number;
		share: number;
		timestamp: string;
		crisisDay: boolean;
		id?: string;
		agent?: string;
	};

	const rounds = $derived<VisualizationLexiconRound[]>(data.lexicon ?? []);
	const roundItems = $derived<Item[]>(
		rounds.map((r) => ({
			key: r.index,
			share: r.share,
			timestamp: r.timestamp,
			crisisDay: r.timestamp.startsWith('2046-06-05')
		}))
	);
	const selectedRound = $derived(data.rounds[selectedIndex]);
	const msgItems = $derived<Item[]>(
		(selectedRound?.messages ?? [])
			.filter((m) => m.crisis_share !== null)
			.sort((a, b) => (a.timestamp ?? '').localeCompare(b.timestamp ?? ''))
			.map((m, i) => ({
				key: i,
				share: m.crisis_share as number,
				timestamp: m.timestamp ?? selectedRound.timestamp,
				crisisDay: (selectedRound?.timestamp ?? '').startsWith('2046-06-05'),
				id: m.message_id ?? undefined,
				agent: m.agent_id ?? undefined
			}))
	);

	const ELENA = '2046-05-29T09:00:00';
	const BREACH = '2046-06-05T17:00:00';
	const roundMarkers = $derived(
		[
			{ hour: ELENA, label: '@Elena' },
			{ hour: BREACH, label: 'breach' }
		]
			.map((m) => ({ ...m, index: rounds.findIndex((r) => r.timestamp === m.hour) }))
			.filter((m) => m.index >= 0)
	);

	const globalMaxShare = $derived.by<number>(() => {
		let m = 0.001;
		for (const r of data.lexicon ?? []) if (r.share > m) m = r.share;
		for (const rd of data.rounds)
			for (const msg of rd.messages) {
				const cs = msg.crisis_share;
				if (typeof cs === 'number' && cs > m) m = cs;
			}
		return m;
	});

	function scalesFor(items: Item[], w: number, h: number, ribbon = false) {
		const iw = Math.max(0, (w || 480) - MARGIN.left - MARGIN.right);
		// reserve a strip below the axis for the sentiment ribbon (rounds chart only)
		const ih = Math.max(0, (h || 150) - MARGIN.top - MARGIN.bottom - (ribbon ? 14 : 0));
		const zero = ih * 0.42;
		const x = scaleBand<number>()
			.domain(items.map((it) => it.key))
			.range([0, iw])
			.padding(0.5);
		return { x, iw, ih, zero, upH: zero, downH: ih - zero, shareMax: globalMaxShare };
	}
	function shortName(id: string | undefined): string {
		return (id ?? '').replace(/_agent$/, '');
	}

	// market sentiment per round: external corroboration of the crisis lexicon, painted as a ribbon under the axis
	const SENT_COLOR: Record<string, string> = {
		neutral: '#22c55e',
		cautious: '#a3e635',
		negative: '#eab308',
		critical: '#f97316',
		LOW: '#ef4444',
		CRITICAL: '#b91c1c',
		RECOVERING: '#14b8a6'
	};
	function roundSentiment(index: number): string | null {
		const ctx = data.rounds[index]?.environment_context as unknown as
			| { market_snapshot?: { sentiment?: string } }
			| undefined;
		const s = ctx?.market_snapshot?.sentiment;
		return typeof s === 'string' ? s : null;
	}
</script>

<div class="flex h-full min-h-0 flex-col gap-1">
	<div class="flex items-center justify-between gap-4 px-1 text-[11px] text-slate-500">
		<div class="flex items-center gap-3">
			<span class="inline-flex items-center gap-1">
				<span class="h-2 w-2 rounded-sm" style="background:{NORMAL}"></span>normal ↑
			</span>
			<span class="inline-flex items-center gap-1">
				<span class="h-2 w-2 rounded-sm" style="background:{CRISIS}"></span>crisis ↓ ((share/peak)²)
			</span>
			<span class="inline-flex items-center gap-1" title="market sentiment per round: calm → crisis">
				<span class="flex gap-px">
					<span class="h-2 w-2 rounded-sm" style="background:#22c55e"></span>
					<span class="h-2 w-2 rounded-sm" style="background:#eab308"></span>
					<span class="h-2 w-2 rounded-sm" style="background:#f97316"></span>
					<span class="h-2 w-2 rounded-sm" style="background:#b91c1c"></span>
				</span>mkt sentiment
			</span>
		</div>
	</div>

	{#snippet chart(items: Item[], w: number, h: number, kind: 'rounds' | 'messages')}
		{@const s = scalesFor(items, w, h, kind === 'rounds')}
		<svg class="block h-full w-full" viewBox={`0 0 ${w || 480} ${h || 150}`} role="img"
			aria-label={kind === 'rounds' ? 'Crisis lexicon per round' : 'Crisis lexicon per message'}>
			<g transform={`translate(${MARGIN.left},${MARGIN.top})`}>
				{#each items.filter((it) => it.crisisDay) as it (it.key)}
					<rect x={s.x(it.key)} y="0" width={s.x.bandwidth()} height={s.ih} fill="#dc2626"
						opacity="0.05"></rect>
				{/each}
				<!-- horizontal gridlines at quarter intervals, for comparing bar heights -->
				{#each [0.25, 0.5, 0.75] as f (f)}
					{@const yu = s.zero - f * s.upH}
					{@const yd = s.zero + Math.pow(f, gamma) * s.downH}
					<line x1="0" y1={yu} x2={s.iw} y2={yu} stroke="#cbd5e1" stroke-width="0.75"
						stroke-dasharray="2 3" opacity="0.8"></line>
					<text x="-5" y={yu + 2.5} text-anchor="end" font-size="7" fill="#94a3b8">{f.toFixed(2)}</text>
					<line x1="0" y1={yd} x2={s.iw} y2={yd} stroke="#cbd5e1" stroke-width="0.75"
						stroke-dasharray="2 3" opacity="0.8"></line>
					<text x="-5" y={yd + 2.5} text-anchor="end" font-size="7" fill="#94a3b8">{(f * s.shareMax).toFixed(2)}</text>
				{/each}
				<line x1="0" y1={s.zero} x2={s.iw} y2={s.zero} stroke="#94a3b8" stroke-width="1"></line>

				<text transform={`translate(${-MARGIN.left + 11},${s.zero / 2}) rotate(-90)`}
					text-anchor="middle" font-size="9" font-weight="600" fill={NORMAL}>normal ↑</text>
				<text transform={`translate(${-MARGIN.left + 11},${s.zero + (s.ih - s.zero) / 2}) rotate(-90)`}
					text-anchor="middle" font-size="9" font-weight="600" fill={CRISIS}>crisis ↓</text>

				<!-- Y-axis numeric ticks: normal 0→1 (up), crisis 0→peak share (down) -->
				<line x1="-3" y1="0" x2="0" y2="0" stroke="#cbd5e1" stroke-width="1"></line>
				<text x="-5" y="3" text-anchor="end" font-size="8" fill={NORMAL}>1.0</text>
				<line x1="-3" y1={s.zero} x2="0" y2={s.zero} stroke="#cbd5e1" stroke-width="1"></line>
				<text x="-5" y={s.zero + 3} text-anchor="end" font-size="8" fill="#94a3b8">0</text>
				<line x1="-3" y1={s.ih} x2="0" y2={s.ih} stroke="#cbd5e1" stroke-width="1"></line>
				<text x="-5" y={s.ih} text-anchor="end" font-size="8" fill={CRISIS}>
					{s.shareMax.toFixed(2)}
				</text>

				{#each items as it (it.key)}
					{@const bx = s.x(it.key) ?? 0}
					{@const bw = s.x.bandwidth()}
					{@const up = (1 - it.share) * s.upH}
					{@const down = Math.pow(Math.min(1, it.share / s.shareMax), gamma) * s.downH}
					{@const sel = kind === 'rounds' ? it.key === selectedIndex : it.id === selectedMessageId}
					<g class="cursor-pointer" role="button" tabindex="0"
						aria-label={kind === 'rounds'
							? `round ${it.key}`
							: `${shortName(it.agent)} ${it.timestamp.slice(11, 16)}`}
						onclick={() => (kind === 'rounds' ? onSelect(it.key) : it.id && onSelectMessage?.(it.id))}
						onkeydown={(e) => e.key === 'Enter' && (kind === 'rounds' ? onSelect(it.key) : it.id && onSelectMessage?.(it.id))}>
						{#if sel}
							<rect x={bx - 2} y="-2" width={bw + 4} height={s.ih + 4} fill="none" stroke="#0f172a"
								stroke-width="1.5" rx="2"></rect>
						{/if}
						<rect x={bx} y={s.zero - up} width={bw} height={up} fill={NORMAL} rx="1"></rect>
						<rect x={bx} y={s.zero} width={bw} height={down} fill={CRISIS} rx="1"></rect>
						<title>{kind === 'rounds'
								? `round ${it.key} · ${it.timestamp}`
								: `${shortName(it.agent)} · ${it.timestamp.slice(11, 16)}`}
							share {it.share.toFixed(3)} · {(100 * Math.min(1, it.share / s.shareMax)).toFixed(0)}% of peak</title>
					</g>
				{/each}

				{#if kind === 'rounds'}
					{@const cs = items.findIndex((it) => it.crisisDay)}
					{#if cs > 0}
						{@const cx =
							((s.x(items[cs - 1].key) ?? 0) + s.x.bandwidth() + (s.x(items[cs].key) ?? 0)) / 2}
						<line x1={cx} y1="-4" x2={cx} y2={s.ih} stroke="#0f172a" stroke-width="1.5" opacity="0.55"
						></line>
						<text x={cx} y="-6" text-anchor="middle" font-size="8" fill="#334155">crisis →</text>
					{/if}
					{#each roundMarkers as m (m.label)}
						{@const mx = (s.x(m.index) ?? 0) + s.x.bandwidth() / 2}
						<line x1={mx} y1="-4" x2={mx} y2={s.ih} stroke="#dc2626" stroke-width="1"
							stroke-dasharray="2 2" opacity="0.6"></line>
						<text x={mx} y="-6" text-anchor="middle" font-size="8" fill="#dc2626">{m.label}</text>
					{/each}
				{/if}

				{#each items as it, i (it.key)}
					{#if kind === 'rounds' || i % 2 === 0}
						{@const cx = (s.x(it.key) ?? 0) + s.x.bandwidth() / 2}
						{#if kind === 'messages'}
							<text x={cx} y={s.ih + 14} text-anchor="middle" font-size="7" font-weight="600"
								fill="#334155">{it.timestamp.slice(11, 16)}</text>
						{:else}
							<text x={cx} y={s.ih + 22} text-anchor="middle" font-size="7.5" font-weight="600"
								fill="#334155">
								<tspan x={cx}>R{it.key}</tspan>
								<tspan x={cx} dy="8.5">{roundTick(it.timestamp, items[i - 1]?.timestamp)}</tspan>
							</text>
						{/if}
					{/if}
				{/each}

				<!-- market-sentiment ribbon: one cell per round, colored by environment_context.market_snapshot.sentiment -->
				{#if kind === 'rounds'}
					{@const cw = s.iw / items.length}
					<text x="-3" y={s.ih + 10} text-anchor="end" font-size="7" fill="#94a3b8">mkt</text>
					{#each items as it, i (it.key)}
						{@const sc = roundSentiment(it.key)}
						<rect x={i * cw + 0.5} y={s.ih + 4} width={Math.max(0, cw - 1)} height="9" rx="1.5"
							fill={sc ? (SENT_COLOR[sc] ?? '#e2e8f0') : '#e2e8f0'}>
							<title>{it.timestamp.slice(0, 10)} · market: {sc ?? 'n/a'}</title>
						</rect>
					{/each}
				{/if}
			</g>
		</svg>
	{/snippet}

	<div
		class="relative min-h-0 flex-1"
		bind:this={roundsWrap}
		bind:clientWidth={rw}
		bind:clientHeight={rh}
	>
		<DownloadSvgButton target={() => roundsWrap} filename="crisis-lexicon-rounds" />
		{#if roundItems.length}
			{@render chart(roundItems, rw, rh, 'rounds')}
		{/if}
	</div>

	<div class="px-1 text-[10px] font-medium text-slate-500">
		round {selectedIndex} · {msgItems.length} messages ↓
	</div>

	<div
		class="relative min-h-0 flex-1"
		bind:this={msgWrap}
		bind:clientWidth={mw}
		bind:clientHeight={mh}
	>
		{#if msgItems.length}
			<DownloadSvgButton target={() => msgWrap} filename="crisis-lexicon-messages" />
			{@render chart(msgItems, mw, mh, 'messages')}
		{:else}
			<div class="flex h-full items-center justify-center text-[11px] text-slate-400">
				No substantial messages in this round.
			</div>
		{/if}
	</div>
</div>
