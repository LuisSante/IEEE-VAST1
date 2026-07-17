<script lang="ts">
	import type { VisualizationData } from '$lib/types/types';
	import { CHANNEL_ORDER, channelColor, channelLabel } from '$lib/constants';

	let {
		data,
		selectedRoundIndex,
		onSelectRound
	}: {
		data: VisualizationData;
		selectedRoundIndex: number;
		onSelectRound: (index: number) => void;
	} = $props();

	const CRISIS_DATE = '2046-06-05';
	const MARGIN = { top: 22, right: 12, bottom: 26, left: 12 };
	const BAR_GAP = 5;
	const GHOST_H = 3; // silent channel placeholder (6 nodes per column, always)

	// per round: per-agent per-channel message counts + channel totals
	const roundStats = $derived(
		data.rounds.map((round) => {
			const byAgent = new Map<string, Map<string, number>>();
			const totals = new Map<string, number>();
			for (const m of round.messages) {
				const a = m.agent_id;
				const c = m.channel || 'unknown';
				totals.set(c, (totals.get(c) ?? 0) + 1);
				if (!a) continue;
				const inner = byAgent.get(a) ?? new Map<string, number>();
				inner.set(c, (inner.get(c) ?? 0) + 1);
				byAgent.set(a, inner);
			}
			return { byAgent, totals };
		})
	);
	const maxTotal = $derived(
		Math.max(1, ...roundStats.map((s) => [...s.totals.values()].reduce((a, b) => a + b, 0)))
	);
	const firstCrisis = $derived(data.rounds.findIndex((r) => r.timestamp.startsWith(CRISIS_DATE)));

	let cw = $state(0),
		chh = $state(0);
	const W = $derived(Math.max(cw || 1000, 700));
	const H = $derived(Math.max(chh || 460, 320));
	const innerW = $derived(W - MARGIN.left - MARGIN.right);
	const innerH = $derived(H - MARGIN.top - MARGIN.bottom);
	const n = $derived(data.rounds.length);
	const colW = $derived(innerW / Math.max(1, n));
	const barW = $derived(Math.max(9, Math.min(16, colW * 0.34)));
	const k = $derived(
		(innerH - (CHANNEL_ORDER.length - 1) * BAR_GAP - 4 * GHOST_H) / maxTotal
	);
	const barX = (i: number) => MARGIN.left + i * colW + (colW - barW) / 2;

	type Node = { channel: string; y0: number; y1: number; count: number };
	// one node per channel per column (6 per column) — silent channels get a ghost slot
	const columns = $derived.by<Node[][]>(() =>
		roundStats.map((s) => {
			const nodes: Node[] = [];
			let y = MARGIN.top;
			for (const c of CHANNEL_ORDER) {
				const count = s.totals.get(c) ?? 0;
				const h = count > 0 ? Math.max(2, count * k) : GHOST_H;
				nodes.push({ channel: c, y0: y, y1: y + h, count });
				y += h + BAR_GAP;
			}
			return nodes;
		})
	);

	type Flow = { from: string; to: string; boundary: number; value: number };
	// flow (r:X → r+1:Y): per agent, a transfer mass of min(vol_r, vol_r+1) is split
	// by the agent's channel shares on both sides — conservative, so ribbons never
	// exceed the node height on either end (activity migration, not fabrication)
	const flows = $derived.by<Flow[]>(() => {
		const out: Flow[] = [];
		for (let i = 0; i < roundStats.length - 1; i++) {
			const acc = new Map<string, number>();
			const cur = roundStats[i].byAgent;
			const next = roundStats[i + 1].byAgent;
			for (const [agent, nextChannels] of next) {
				const prevChannels = cur.get(agent);
				if (!prevChannels) continue; // agent inactive in round i → no origin
				const prevTotal = [...prevChannels.values()].reduce((a, b) => a + b, 0);
				const nextTotal = [...nextChannels.values()].reduce((a, b) => a + b, 0);
				if (!prevTotal || !nextTotal) continue;
				const mass = Math.min(prevTotal, nextTotal);
				for (const [Y, nY] of nextChannels)
					for (const [X, nX] of prevChannels)
						acc.set(
							`${X}|${Y}`,
							(acc.get(`${X}|${Y}`) ?? 0) + mass * (nX / prevTotal) * (nY / nextTotal)
						);
			}
			for (const [key, value] of acc) {
				const [from, to] = key.split('|');
				out.push({ from, to, boundary: i, value });
			}
		}
		return out;
	});

	// declutter controls: same-channel continuity ribbons carry little info and
	// dominate the ink — dim them (or hide in migration mode); tiny flows are noise
	let mode = $state<'all' | 'migration'>('all');
	let minFlow = $state(1);
	const visibleFlows = $derived(
		flows.filter(
			(f) => f.value >= minFlow && (mode === 'all' || f.from !== f.to)
		)
	);

	type Ribbon = Flow & { d: string; width: number };
	// pack ribbons on each node edge (sankey-style): outgoing stacked on the right
	// edge of the source, incoming on the left edge of the target
	const ribbons = $derived.by<Ribbon[]>(() => {
		const chIndex = (c: string) => CHANNEL_ORDER.indexOf(c);
		const nodeOf = (i: number, c: string) => columns[i]?.find((node) => node.channel === c);
		const outCursor = new Map<string, number>();
		const inCursor = new Map<string, number>();
		const sorted = [...visibleFlows].sort(
			(a, b) =>
				a.boundary - b.boundary ||
				chIndex(a.from) - chIndex(b.from) ||
				chIndex(a.to) - chIndex(b.to)
		);
		const out: Ribbon[] = [];
		for (const f of sorted) {
			const s = nodeOf(f.boundary, f.from);
			const t = nodeOf(f.boundary + 1, f.to);
			if (!s || !t || s.count === 0 || t.count === 0) continue;
			const width = Math.max(0.8, f.value * k);
			const so = outCursor.get(`${f.boundary}|${f.from}`) ?? 0;
			const ti = inCursor.get(`${f.boundary + 1}|${f.to}`) ?? 0;
			const sy = Math.min(s.y0 + so + width / 2, s.y1 - width / 2);
			const ty = Math.min(t.y0 + ti + width / 2, t.y1 - width / 2);
			outCursor.set(`${f.boundary}|${f.from}`, so + width);
			inCursor.set(`${f.boundary + 1}|${f.to}`, ti + width);
			const x1 = barX(f.boundary) + barW;
			const x2 = barX(f.boundary + 1);
			const cx = (x1 + x2) / 2;
			out.push({ ...f, width, d: `M ${x1} ${sy} C ${cx} ${sy} ${cx} ${ty} ${x2} ${ty}` });
		}
		return out;
	});

	function roundLabel(timestamp: string): string {
		if (timestamp.startsWith(CRISIS_DATE)) {
			const h = parseInt(timestamp.slice(11, 13), 10);
			return `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? 'AM' : 'PM'}`;
		}
		return timestamp.slice(5, 10);
	}
</script>

<div class="flex h-full min-h-0 flex-col">
	<div class="flex items-center justify-between gap-3 px-1 pb-1">
		<span class="text-[11px] text-slate-500">
			column = round · node = channel (6 per column) · ribbon = where each sender's activity moves
			next round
		</span>
		<span class="flex shrink-0 items-center gap-3">
			<span class="flex flex-wrap items-center gap-x-2.5 gap-y-1">
				{#each CHANNEL_ORDER as c (c)}
					<span class="inline-flex items-center gap-1 text-[10px] text-slate-500">
						<span class="h-2.5 w-2.5 rounded-sm" style={`background:${channelColor(c)}`}></span>
						{channelLabel(c)}
					</span>
				{/each}
			</span>
			<label
				class="flex items-center gap-1 text-[10px] text-slate-500"
				title="hide ribbons carrying less than this many messages"
			>
				min
				<input type="range" min="0" max="4" step="0.5" bind:value={minFlow} class="w-14" />
				<span class="w-4 tabular-nums">{minFlow}</span>
			</label>
			<div class="inline-flex rounded-md border border-slate-200 p-0.5 text-[10px] font-medium">
				<button
					onclick={() => (mode = 'all')}
					class={`rounded px-1.5 py-0.5 ${mode === 'all' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
				>
					all
				</button>
				<button
					onclick={() => (mode = 'migration')}
					class={`rounded px-1.5 py-0.5 ${mode === 'migration' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
					title="only ribbons that change channel — the behavior shifts"
				>
					migration
				</button>
			</div>
		</span>
	</div>

	<div class="min-h-0 flex-1" bind:clientWidth={cw} bind:clientHeight={chh}>
		<svg
			class="block h-full w-full"
			viewBox={`0 0 ${W} ${H}`}
			role="img"
			aria-label="Sankey: rounds as columns, channels as nodes, ribbons show activity migration"
		>
			<!-- crisis shading + divider -->
			{#if firstCrisis > 0}
				{@const x = MARGIN.left + firstCrisis * colW}
				<rect {x} y={MARGIN.top - 6} width={innerW - firstCrisis * colW} height={innerH + 6}
					fill="#dc2626" opacity="0.04"></rect>
				<line x1={x} y1={MARGIN.top - 6} x2={x} y2={MARGIN.top + innerH} stroke="#d92d20"
					stroke-width="2" stroke-dasharray="3 2"></line>
				<text x={x + (innerW - firstCrisis * colW) / 2} y={MARGIN.top - 10} text-anchor="middle"
					font-size="10" font-weight="700" fill="#b42318">CRISIS DAY</text>
			{/if}

			<!-- ribbons (stroke sankey-style, colored by source channel) -->
			{#each ribbons as r (`${r.boundary}:${r.from}:${r.to}`)}
				<path
					d={r.d}
					fill="none"
					stroke={channelColor(r.from)}
					stroke-width={r.width}
					stroke-opacity={r.from === r.to ? 0.12 : 0.5}
					class="transition-opacity hover:stroke-opacity-80"
				>
					<title
						>{channelLabel(r.from)} (r{r.boundary}) → {channelLabel(r.to)} (r{r.boundary + 1}) · ~{r.value.toFixed(
							1
						)} msgs</title
					>
				</path>
			{/each}

			<!-- channel nodes: 6 per column, ghosts for silent channels -->
			{#each columns as nodes, i (i)}
				{#each nodes as node (node.channel)}
					{#if node.count > 0}
						<rect
							x={barX(i)}
							y={node.y0}
							width={barW}
							height={node.y1 - node.y0}
							rx="2"
							fill={channelColor(node.channel)}
							stroke={i === selectedRoundIndex ? '#0f172a' : 'white'}
							stroke-width={i === selectedRoundIndex ? 1.8 : 0.8}
							class="cursor-pointer"
							role="button"
							tabindex="0"
							aria-label={`${node.channel} round ${i}: ${node.count} messages`}
							onclick={() => onSelectRound(i)}
							onkeydown={(ev) => ev.key === 'Enter' && onSelectRound(i)}
						>
							<title>{channelLabel(node.channel)} · round {i} · {node.count} msgs</title>
						</rect>
					{:else}
						<rect x={barX(i)} y={node.y0} width={barW} height={GHOST_H} rx="1" fill="none"
							stroke="#cbd5e1" stroke-width="0.8" stroke-dasharray="2 2">
							<title>{channelLabel(node.channel)} · round {i} · silent</title>
						</rect>
					{/if}
				{/each}
			{/each}

			<!-- x labels -->
			{#each data.rounds as round, i (i)}
				<text
					x={barX(i) + barW / 2}
					y={H - 8}
					text-anchor="middle"
					font-size="8.5"
					font-weight={i === selectedRoundIndex ? '700' : '400'}
					fill={i === selectedRoundIndex ? '#0f172a' : '#94a3b8'}>{roundLabel(round.timestamp)}</text
				>
			{/each}
		</svg>
	</div>
</div>
