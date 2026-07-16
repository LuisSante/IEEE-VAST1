<script lang="ts">
	import type { VisualizationData, VisualizationEvent } from '$lib/types/types';

	let { data }: { data: VisualizationData } = $props();

	// channel rows (Y), matching the event files' channel keys, with short labels
	const CHANNELS = [
		'comms',
		'one on one',
		'side huddle',
		'official post',
		'personal post',
		'anonymous post'
	];
	const CH_LABEL: Record<string, string> = {
		comms: 'huddle',
		'one on one': '1 on 1',
		'side huddle': 'side',
		'official post': 'official',
		'personal post': 'personal',
		'anonymous post': 'anonymous'
	};
	const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

	const events = $derived<VisualizationEvent[]>(data.events ?? []);
	const rounds = $derived(data.rounds);
	const nRounds = $derived(rounds.length);
	const firstCrisis = $derived(rounds.findIndex((r) => r.timestamp.startsWith('2046-06-05')));

	// color by crisis level: green (calm) → amber → red (crisis), over the range seen
	const shareRange = $derived.by(() => {
		if (!events.length) return { lo: 0, hi: 1 };
		let lo = Infinity,
			hi = -Infinity;
		for (const e of events) {
			if (e.crisis_share < lo) lo = e.crisis_share;
			if (e.crisis_share > hi) hi = e.crisis_share;
		}
		return { lo, hi: hi > lo ? hi : lo + 1e-6 };
	});
	function lerp(a: number[], b: number[], t: number): string {
		const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
		return `rgb(${c[0]},${c[1]},${c[2]})`;
	}
	function crisisColor(share: number): string {
		const t = Math.min(1, Math.max(0, (share - shareRange.lo) / (shareRange.hi - shareRange.lo)));
		const green = [22, 163, 74],
			amber = [234, 179, 8],
			red = [220, 38, 38];
		return t < 0.5 ? lerp(green, amber, t * 2) : lerp(amber, red, (t - 0.5) * 2);
	}

	// channel → round → events (sorted by start); ≤5 per cell
	const byCell = $derived.by<Record<string, Record<number, VisualizationEvent[]>>>(() => {
		const m: Record<string, Record<number, VisualizationEvent[]>> = {};
		for (const ch of CHANNELS) m[ch] = {};
		for (const e of events) {
			if (!m[e.channel]) continue;
			(m[e.channel][e.round] ??= []).push(e);
		}
		for (const ch of CHANNELS)
			for (const r of Object.keys(m[ch]))
				m[ch][+r].sort((a, b) => a.start.localeCompare(b.start));
		return m;
	});

	// per-round time window [min start, max end] across all its events (all channels),
	// so a cell becomes a mini-Gantt whose X aligns across channel rows in the column
	const roundWindow = $derived.by<Record<number, { t0: number; t1: number }>>(() => {
		const w: Record<number, { t0: number; t1: number }> = {};
		for (const e of events) {
			const s = Date.parse(e.start),
				en = Date.parse(e.end);
			const cur = w[e.round];
			if (!cur) w[e.round] = { t0: s, t1: en };
			else {
				if (s < cur.t0) cur.t0 = s;
				if (en > cur.t1) cur.t1 = en;
			}
		}
		return w;
	});

	function roundLabel(ts: string): string {
		if (ts.startsWith('2046-06-05')) {
			const h = parseInt(ts.slice(11, 13), 10);
			return `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? 'AM' : 'PM'}`;
		}
		return `${MONTHS[parseInt(ts.slice(5, 7), 10) - 1]} ${parseInt(ts.slice(8, 10), 10)}`;
	}
	function shortActor(a: string): string {
		return a.replace(/-Agent$/, '');
	}

	const TIP_W = 288,
		TIP_H = 150;
	let hovered = $state<VisualizationEvent | null>(null);
	let tip = $state({ x: 0, y: 0 });
	let host: HTMLDivElement | undefined;
	function onMove(ev: MouseEvent, e: VisualizationEvent) {
		hovered = e;
		const r = host?.getBoundingClientRect();
		const hostW = r?.width ?? 0,
			hostH = r?.height ?? 0;
		let x = ev.clientX - (r?.left ?? 0) + 14;
		let y = ev.clientY - (r?.top ?? 0) + 14;
		if (x + TIP_W > hostW) x = ev.clientX - (r?.left ?? 0) - TIP_W - 14;
		if (y + TIP_H > hostH) y = hostH - TIP_H - 4;
		tip = { x: Math.max(4, x), y: Math.max(4, y) };
	}

	const cols = $derived(`72px repeat(${nRounds}, minmax(0, 1fr))`);
	const rowsTpl = $derived(`auto repeat(${CHANNELS.length}, minmax(0, 1fr)) auto`);
</script>

<div bind:this={host} class="relative flex h-full min-h-0 flex-col">
	<div class="flex items-center justify-between px-1 pb-1.5 text-[11px] text-slate-500">
		<span>{events.length} events · channel × round · ≤5 per cell · color = crisis level</span>
		<span class="inline-flex items-center gap-1.5">
			calm
			<span class="h-2 w-16 rounded-sm"
				style="background:linear-gradient(90deg,#16a34a,#eab308,#dc2626)"></span>
			crisis
		</span>
	</div>

	<div class="min-h-0 flex-1 overflow-hidden" style={`display:grid; grid-template-columns:${cols}; grid-template-rows:${rowsTpl}`}>
		<!-- top banner row: CRISIS DAY over the crisis-day columns -->
		<div></div>
		{#if firstCrisis > 0}
			<div style={`grid-column: span ${firstCrisis}`}></div>
			<div style={`grid-column: span ${nRounds - firstCrisis}`}
				class="flex items-center justify-center border-l-2 border-red-500 text-[10px] font-bold tracking-wide text-red-600">
				CRISIS DAY
			</div>
		{:else}
			<div style={`grid-column: span ${nRounds}`}></div>
		{/if}

		<!-- channel rows -->
		{#each CHANNELS as ch (ch)}
			<div class="flex items-center justify-end pr-2 text-[11px] font-medium text-slate-600">
				{CH_LABEL[ch]}
			</div>
			{#each rounds as round, i (i)}
				{@const cell = byCell[ch]?.[i] ?? []}
				{@const crisisDay = round.timestamp.startsWith('2046-06-05')}
				{@const win = roundWindow[i]}
				{@const span = win && win.t1 > win.t0 ? win.t1 - win.t0 : 1}
				<!-- mini-Gantt: 5 vertical lanes, events placed by start/end -->
				<div
					class="relative overflow-hidden border-r border-b border-slate-100 {i === firstCrisis
						? 'border-l-2 border-l-red-500'
						: ''}"
					style={crisisDay ? 'background:rgba(220,38,38,0.03)' : ''}
				>
					{#each cell as e, li (e.event_id)}
						{@const s = Date.parse(e.start)}
						{@const left = win ? Math.max(0, Math.min(97, ((s - win.t0) / span) * 100)) : 0}
						{@const w = win ? Math.max(2, ((Date.parse(e.end) - s) / span) * 100) : 100}
						<div
							class="absolute cursor-pointer rounded-sm"
							style={`top:${Math.min(li, 4) * 20}%; height:18%; left:${left}%; width:${w}%; min-width:3px; background:${crisisColor(e.crisis_share)}; box-shadow:${hovered?.event_id === e.event_id ? '0 0 0 1.5px #0f172a' : 'none'}`}
							role="button"
							tabindex="0"
							aria-label={e.description}
							onmousemove={(ev) => onMove(ev, e)}
							onmouseleave={() => (hovered = null)}
						></div>
					{/each}
				</div>
			{/each}
		{/each}

		<!-- bottom labels row: dates / hours -->
		<div></div>
		{#each rounds as round, i (i)}
			<div class="flex items-start justify-center pt-1 text-[8.5px] text-slate-400 {i ===
			firstCrisis
				? 'border-l-2 border-l-red-500'
				: ''}">
				{roundLabel(round.timestamp)}
			</div>
		{/each}
	</div>

	{#if hovered}
		<div class="pointer-events-none absolute z-10 w-72 rounded-lg border border-slate-300 bg-white p-2.5 text-[11px] shadow-lg"
			style={`left:${tip.x}px; top:${tip.y}px`}>
			<div class="mb-1 flex items-center justify-between gap-2">
				<span class="font-mono text-[10px] text-slate-400">{hovered.event_id}</span>
				<span class="rounded px-1.5 py-0.5 font-semibold text-white"
					style={`background:${crisisColor(hovered.crisis_share)}`}>
					crisis {(hovered.crisis_share * 100).toFixed(0)}%
				</span>
			</div>
			<div class="mb-1 text-[10px] text-slate-500">
				{hovered.channel} · {hovered.start.slice(5, 16).replace('T', ' ')} · {hovered.messages
					.length} msgs
			</div>
			<p class="mb-1.5 leading-snug font-medium text-slate-800">{hovered.description}</p>
			<p class="leading-snug text-slate-600">
				<span class="font-semibold text-slate-500">outcome:</span>
				{hovered.outcome}
			</p>
			{#if hovered.actors.length}
				<p class="mt-1.5 text-[10px] text-slate-400">{hovered.actors.map(shortActor).join(' · ')}</p>
			{/if}
		</div>
	{/if}
</div>
