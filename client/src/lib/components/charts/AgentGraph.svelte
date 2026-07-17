<script lang="ts">
	import type { VisualizationData, VisualizationMessage } from '$lib/types/types';
	import {
		CHANNEL_ORDER,
		buildAgentColorMap,
		channelColor,
		channelLabel,
		agentShortName,
		UNKNOWN_AGENT_COLOR
	} from '$lib/constants';
	import { topicColor } from '$lib/topicColors';

	let {
		data,
		selectedRoundIndex,
		onSelectRound
	}: {
		data: VisualizationData;
		selectedRoundIndex: number;
		onSelectRound: (index: number) => void;
	} = $props();

	// recipients use roles, messages use agent_ids — bridge them
	const ROLE_TO_ID: Record<string, string> = {
		pr: 'pr_agent',
		legal: 'legal_agent',
		platform_trust: 'quality_agent',
		social_manager: 'social_media_agent',
		pr_intern: 'pr_intern_agent',
		intern: 'intern_agent',
		judge: 'judge_agent'
	};

	const colorByAgent = $derived(buildAgentColorMap(data.agent_ids));
	const round = $derived(data.rounds[selectedRoundIndex]);

	// message_id → message (all rounds; replies can cross rounds)
	const messageById = $derived.by(() => {
		const m = new Map<string, VisualizationMessage>();
		for (const r of data.rounds)
			for (const msg of r.messages) if (msg.message_id) m.set(msg.message_id, msg);
		return m;
	});

	type AAEdge = { source: string; target: string; messages: VisualizationMessage[] };
	type ACEdge = { agent: string; channel: string; messages: VisualizationMessage[] };
	type Graph = { aa: AAEdge[]; ac: ACEdge[]; active: Set<string>; channels: Set<string> };

	// who a message addresses: specific recipients ∪ resolved reply author
	function targetsOf(m: VisualizationMessage): Set<string> {
		const targets = new Set<string>();
		for (const rp of m.recipients ?? []) {
			const B = ROLE_TO_ID[rp];
			if (rp !== 'ALL' && B && B !== m.agent_id) targets.add(B);
		}
		const parent = m.responding_to ? messageById.get(m.responding_to) : undefined;
		if (parent?.agent_id && parent.agent_id !== m.agent_id) targets.add(parent.agent_id);
		return targets;
	}

	// per-round graph: agent→agent edges (specific recipients ∪ resolved replies)
	// and agent→channel edges (participation). Isolated agents = no edges at all.
	function buildGraph(index: number): Graph {
		const aa = new Map<string, AAEdge>();
		const ac = new Map<string, ACEdge>();
		const active = new Set<string>();
		for (const m of data.rounds[index]?.messages ?? []) {
			const A = m.agent_id;
			if (!A) continue;
			const channel = m.channel || 'unknown';
			const ck = `${A}|${channel}`;
			const ace = ac.get(ck) ?? { agent: A, channel, messages: [] };
			ace.messages.push(m);
			ac.set(ck, ace);
			active.add(A);

			for (const B of targetsOf(m)) {
				const k = `${A}→${B}`;
				const e = aa.get(k) ?? { source: A, target: B, messages: [] };
				e.messages.push(m);
				aa.set(k, e);
				active.add(B);
			}
		}
		return {
			aa: [...aa.values()],
			ac: [...ac.values()],
			active,
			channels: new Set([...ac.values()].map((e) => e.channel))
		};
	}

	// the trio: previous, current, next round (null when out of range)
	const trio = $derived.by<{ index: number; g: Graph }[]>(() =>
		[selectedRoundIndex - 1, selectedRoundIndex, selectedRoundIndex + 1]
			.filter((i) => i >= 0 && i < data.rounds.length)
			.map((index) => ({ index, g: buildGraph(index) }))
	);
	// shared width scale so edge thickness is comparable across the three panels
	const maxAA = $derived(
		Math.max(1, ...trio.flatMap(({ g }) => g.aa.map((e) => e.messages.length)))
	);

	// fixed layout (same coordinate system in every panel): agents on an inner
	// circle, channels (squares) on an outer ring — same slot every round
	const W = 460;
	const H = 430;
	const cx = W / 2;
	const cy = H / 2;
	const rAgents = Math.min(W, H) * 0.27;
	const rChannels = Math.min(W, H) * 0.43;

	function agentPos(id: string): { x: number; y: number } {
		const i = data.agent_ids.indexOf(id);
		const angle = (i / Math.max(1, data.agent_ids.length)) * 2 * Math.PI - Math.PI / 2;
		return { x: cx + rAgents * Math.cos(angle), y: cy + rAgents * Math.sin(angle) };
	}
	function channelPos(channel: string): { x: number; y: number } {
		const i = Math.max(0, CHANNEL_ORDER.indexOf(channel));
		const angle =
			(i / Math.max(1, CHANNEL_ORDER.length)) * 2 * Math.PI - Math.PI / 2 + Math.PI / 6.5;
		return { x: cx + rChannels * Math.cos(angle), y: cy + rChannels * Math.sin(angle) };
	}

	// curved path for A→B (bend separates A→B from B→A)
	function aaPath(e: AAEdge): string {
		const s = agentPos(e.source);
		const t = agentPos(e.target);
		const mx = (s.x + t.x) / 2;
		const my = (s.y + t.y) / 2;
		const dx = t.x - s.x;
		const dy = t.y - s.y;
		const len = Math.max(1, Math.hypot(dx, dy));
		const bend = 20;
		return `M ${s.x} ${s.y} Q ${mx - (dy / len) * bend} ${my + (dx / len) * bend} ${t.x} ${t.y}`;
	}

	// selections are filters, not snapshots — they persist across round changes
	// (a selected pair keeps its panel while you scrub the timeline)
	type Selection =
		| { kind: 'pair'; source: string; target: string }
		| { kind: 'ac'; agent: string; channel: string }
		| { kind: 'agent'; id: string }
		| { kind: 'channel'; channel: string }
		| null;
	let selection = $state<Selection>(null);

	// the selection is a message filter — same rule applied to any round
	function messagesFor(
		sel: Exclude<Selection, null>,
		messages: VisualizationMessage[]
	): VisualizationMessage[] {
		if (sel.kind === 'pair')
			return messages.filter((m) => m.agent_id === sel.source && targetsOf(m).has(sel.target));
		if (sel.kind === 'ac')
			return messages.filter((m) => m.agent_id === sel.agent && m.channel === sel.channel);
		if (sel.kind === 'agent') return messages.filter((m) => m.agent_id === sel.id);
		return messages.filter((m) => m.channel === sel.channel);
	}

	const panelMessages = $derived.by<VisualizationMessage[]>(() => {
		const sel = selection;
		if (!sel) return [];
		return [...messagesFor(sel, round?.messages ?? [])].sort((a, b) =>
			(a.timestamp ?? '').localeCompare(b.timestamp ?? '')
		);
	});
	const panelTitle = $derived.by(() => {
		if (!selection) return null;
		if (selection.kind === 'pair')
			return `${agentShortName(selection.source)} → ${agentShortName(selection.target)}`;
		if (selection.kind === 'ac')
			return `${agentShortName(selection.agent)} @ ${channelLabel(selection.channel)}`;
		if (selection.kind === 'agent') return agentShortName(selection.id);
		return channelLabel(selection.channel);
	});

	const isSelectedEdge = (e: AAEdge) =>
		selection?.kind === 'pair' &&
		selection.source === e.source &&
		selection.target === e.target;

	// ── triplet analytics: (A₁, A₂, R) → feature vector, and the pair's series ──
	function crisisColor(share: number | null): string {
		if (share == null) return '#cbd5e1';
		const t = Math.min(1, share / 0.9);
		const lerp = (a: number[], b: number[], k: number) =>
			`rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',')})`;
		return t < 0.5
			? lerp([22, 163, 74], [234, 179, 8], t * 2)
			: lerp([234, 179, 8], [220, 38, 38], (t - 0.5) * 2);
	}

	// the selection's history across all rounds: volume + mean crisis share
	const selectionHistory = $derived.by<{ count: number; crisis: number | null }[] | null>(() => {
		const sel = selection;
		if (!sel) return null;
		return data.rounds.map((r) => {
			const msgs = messagesFor(sel, r.messages);
			const shares = msgs
				.map((m) => m.crisis_share)
				.filter((x): x is number => typeof x === 'number');
			return {
				count: msgs.length,
				crisis: shares.length ? shares.reduce((a, b) => a + b, 0) / shares.length : null
			};
		});
	});
	const historyMaxCount = $derived(
		selectionHistory ? Math.max(1, ...selectionHistory.map((h) => h.count)) : 1
	);

	// stats of the current triplet (selected pair, current round)
	const STOPWORDS = new Set(
		`the a an to and of in on for we i you is are be it that this with as at our my your if not no have has will can do was were they their them but or so just me us from by about what when how get need its all out up now one more than then there here been who which before after into over under both same too very still also because while where why am pm re ll ve don isn didn doesn`.split(
			' '
		)
	);
	const tripletStats = $derived.by(() => {
		if (!selection || !panelMessages.length) return null;
		const shares = panelMessages
			.map((m) => m.crisis_share)
			.filter((x): x is number => typeof x === 'number');
		const crisis = shares.length ? shares.reduce((a, b) => a + b, 0) / shares.length : null;
		// dominant topic = mode of message_topic over the triplet's messages
		const mt = data.topics?.message_topic ?? {};
		const counts = new Map<number, number>();
		for (const m of panelMessages) {
			const t = m.message_id != null ? mt[m.message_id] : undefined;
			if (t != null) counts.set(t, (counts.get(t) ?? 0) + 1);
		}
		let topic: number | null = null,
			max = 0;
		for (const [t, c] of counts) if (c > max) ((max = c), (topic = t));
		// most frequent content words (local approximation of "important words")
		const freq = new Map<string, number>();
		for (const m of panelMessages)
			for (const w of (m.message ?? '').toLowerCase().match(/[a-z]{3,}/g) ?? [])
				if (!STOPWORDS.has(w)) freq.set(w, (freq.get(w) ?? 0) + 1);
		const topWords = [...freq.entries()]
			.sort((a, b) => b[1] - a[1])
			.slice(0, 4)
			.map(([w]) => w);
		return { crisis, topic, topWords };
	});

	function shortTs(index: number): string {
		return data.rounds[index]?.timestamp.slice(5, 16).replace('T', ' ') ?? '';
	}
</script>

{#snippet graphSvg(g: Graph, interactive: boolean)}
	<svg
		class="block h-full w-full"
		viewBox={`0 0 ${W} ${H}`}
		role="img"
		aria-label="Communication graph"
	>
		<defs>
			<marker
				id="arrow-neutral"
				viewBox="0 0 10 10"
				refX="9"
				refY="5"
				markerWidth="7"
				markerHeight="7"
				orient="auto-start-reverse"
			>
				<path d="M 0 0 L 10 5 L 0 10 z" fill="#64748b"></path>
			</marker>
		</defs>

		<!-- agent → channel participation (click = that agent's messages there) -->
		{#each g.ac as e (e.agent + e.channel)}
			{@const a = agentPos(e.agent)}
			{@const c = channelPos(e.channel)}
			{@const active =
				interactive &&
				selection?.kind === 'ac' &&
				selection.agent === e.agent &&
				selection.channel === e.channel}
			<line
				x1={a.x}
				y1={a.y}
				x2={c.x}
				y2={c.y}
				stroke={channelColor(e.channel)}
				stroke-width={active ? 2 : 1}
				stroke-dasharray="3 3"
				opacity={active ? 0.9 : 0.35}
			></line>
			{#if interactive}
				<line
					x1={a.x}
					y1={a.y}
					x2={c.x}
					y2={c.y}
					stroke="transparent"
					stroke-width="9"
					class="cursor-pointer"
					role="button"
					tabindex="0"
					aria-label={`${e.agent} in ${e.channel}, ${e.messages.length} messages`}
					onclick={() => (selection = { kind: 'ac', agent: e.agent, channel: e.channel })}
					onkeydown={(ev) =>
						ev.key === 'Enter' && (selection = { kind: 'ac', agent: e.agent, channel: e.channel })}
				>
					<title
						>{agentShortName(e.agent)} @ {channelLabel(e.channel)} · {e.messages.length} msgs</title
					>
				</line>
			{/if}
		{/each}

		<!-- agent → agent edges (weight = #messages; channel lives in the channel nodes) -->
		{#each g.aa as e (e.source + e.target)}
			<path
				d={aaPath(e)}
				fill="none"
				stroke="#64748b"
				stroke-width={1.5 + 6 * (e.messages.length / maxAA)}
				opacity={interactive && isSelectedEdge(e) ? 1 : 0.65}
				marker-end="url(#arrow-neutral)"
				class={interactive ? 'cursor-pointer' : ''}
				style={interactive && isSelectedEdge(e) ? 'filter:drop-shadow(0 0 2px #0f172a)' : ''}
				role="button"
				tabindex="0"
				aria-label={`${e.source} to ${e.target}, ${e.messages.length} messages`}
				onclick={() =>
					interactive && (selection = { kind: 'pair', source: e.source, target: e.target })}
				onkeydown={(ev) =>
					ev.key === 'Enter' &&
					interactive &&
					(selection = { kind: 'pair', source: e.source, target: e.target })}
			>
				<title>{agentShortName(e.source)} → {agentShortName(e.target)} · {e.messages.length} msgs</title>
			</path>
		{/each}

		<!-- channel nodes (squares) — only channels present this round -->
		{#each CHANNEL_ORDER as c (c)}
			{#if g.channels.has(c)}
				{@const p = channelPos(c)}
				<g
					class={interactive ? 'cursor-pointer' : ''}
					role="button"
					tabindex="0"
					aria-label={`channel ${c}`}
					onclick={() => interactive && (selection = { kind: 'channel', channel: c })}
					onkeydown={(ev) =>
						ev.key === 'Enter' && interactive && (selection = { kind: 'channel', channel: c })}
				>
					<rect
						x={p.x - 9}
						y={p.y - 9}
						width="18"
						height="18"
						rx="3"
						fill="white"
						stroke={channelColor(c)}
						stroke-width={interactive && selection?.kind === 'channel' && selection.channel === c
							? 3
							: 2}
					></rect>
					<title>{channelLabel(c)}</title>
					<text
						x={p.x}
						y={p.y + (p.y < cy ? -14 : 22)}
						text-anchor="middle"
						font-size="9"
						fill={channelColor(c)}
						font-weight="600">{channelLabel(c)}</text
					>
				</g>
			{/if}
		{/each}

		<!-- agent nodes (circles) — always all 7; no edges = isolated -->
		{#each data.agent_ids as id (id)}
			{@const p = agentPos(id)}
			{@const isolated = !g.active.has(id)}
			<g
				class={interactive ? 'cursor-pointer' : ''}
				role="button"
				tabindex="0"
				aria-label={`agent ${id}${isolated ? ' (isolated)' : ''}`}
				onclick={() => interactive && (selection = { kind: 'agent', id })}
				onkeydown={(ev) => ev.key === 'Enter' && interactive && (selection = { kind: 'agent', id })}
			>
				<circle
					cx={p.x}
					cy={p.y}
					r="13"
					fill={colorByAgent[id] ?? UNKNOWN_AGENT_COLOR}
					opacity={isolated ? 0.3 : 1}
					stroke={interactive && selection?.kind === 'agent' && selection.id === id
						? '#0f172a'
						: 'white'}
					stroke-width={interactive && selection?.kind === 'agent' && selection.id === id ? 3 : 2}
					stroke-dasharray={isolated ? '3 2' : 'none'}
				></circle>
				<title>{id}{isolated ? ' · isolated this round' : ''}</title>
				<text
					x={p.x}
					y={p.y + (p.y < cy ? -18 : 26)}
					text-anchor="middle"
					font-size="10"
					font-weight="600"
					fill={isolated ? '#94a3b8' : '#334155'}>{agentShortName(id)}</text
				>
			</g>
		{/each}
	</svg>
{/snippet}

<div class="flex h-full min-h-0 gap-2">
	<!-- graphs: n-1 · n (current) · n+1 -->
	<div class="flex min-h-0 flex-1 flex-col">
		<div class="flex items-center justify-end px-1 pb-1">
			<span class="text-[10px] text-slate-400">
				○ agent · □ channel · edge = messages (click) · lone circle = isolated agent
			</span>
		</div>

		<div class="flex min-h-0 flex-1 gap-2">
			{#each trio as { index, g } (index)}
				{@const isCurrent = index === selectedRoundIndex}
				{#if isCurrent}
					<div class="flex min-h-0 flex-1 flex-col rounded-lg border-2 border-slate-800">
						<div class="border-b border-slate-200 px-2 py-1 text-center text-[11px] font-bold text-slate-800">
							round {index} · {shortTs(index)}
						</div>
						<div class="min-h-0 flex-1">
							{@render graphSvg(g, true)}
						</div>
					</div>
				{:else}
					<button
						class="flex min-h-0 flex-1 flex-col rounded-lg border border-slate-200 opacity-70 transition-opacity hover:opacity-100"
						onclick={() => onSelectRound(index)}
						title={`go to round ${index}`}
					>
						<div class="w-full border-b border-slate-100 px-2 py-1 text-center text-[10px] font-medium text-slate-500">
							{index < selectedRoundIndex ? '‹ ' : ''}round {index} · {shortTs(index)}{index >
							selectedRoundIndex
								? ' ›'
								: ''}
						</div>
						<div class="pointer-events-none min-h-0 w-full flex-1">
							{@render graphSvg(g, false)}
						</div>
					</button>
				{/if}
			{/each}
		</div>

		<!-- timeline slider -->
		<div class="flex items-center gap-3 px-2 pt-1.5">
			<input
				type="range"
				min="0"
				max={data.rounds.length - 1}
				step="1"
				value={selectedRoundIndex}
				oninput={(e) => onSelectRound(+e.currentTarget.value)}
				class="min-w-0 flex-1"
			/>
			<span class="shrink-0 text-xs font-semibold text-slate-600">
				round {selectedRoundIndex} · {shortTs(selectedRoundIndex)}
			</span>
		</div>
	</div>

	<!-- edge/node messages panel -->
	<div class="flex w-80 shrink-0 flex-col rounded-lg border border-slate-200">
		<div class="border-b border-slate-200 px-3 py-2">
			<h3 class="text-xs font-semibold text-slate-700">
				{panelTitle ?? 'Messages'}
			</h3>
			<p class="text-[10px] text-slate-500">
				{selection
					? `${panelMessages.length} message${panelMessages.length === 1 ? '' : 's'} · round ${selectedRoundIndex}`
					: 'Click an edge, agent or channel in the current round.'}
			</p>
		</div>

		{#if selection && selectionHistory}
			<div class="border-b border-slate-200 px-3 py-2">
				{#if tripletStats}
					<div class="mb-1.5 flex flex-wrap items-center gap-1 text-[10px]">
						{#if tripletStats.crisis != null}
							<span
								class="rounded px-1.5 py-0.5 font-semibold text-white"
								style={`background:${crisisColor(tripletStats.crisis)}`}
							>
								crisis {(tripletStats.crisis * 100).toFixed(0)}%
							</span>
						{/if}
						{#if tripletStats.topic != null}
							<span
								class="rounded px-1.5 py-0.5 font-semibold text-white"
								style={`background:${topicColor(tripletStats.topic, data.topics?.keywords?.[tripletStats.topic])}`}
							>
								T{tripletStats.topic}: {data.topics?.labels?.[tripletStats.topic] ?? ''}
							</span>
						{/if}
						{#if tripletStats.topWords.length}
							<span class="font-mono text-slate-500">{tripletStats.topWords.join(' · ')}</span>
						{/if}
					</div>
				{/if}
				<!-- the selection's series across all rounds: height = volume, color = crisis -->
				<svg viewBox="0 0 236 50" class="block w-full" role="img"
					aria-label="Selection message volume per round">
					{#each selectionHistory as h, i (i)}
						{@const bw = 236 / selectionHistory.length}
						{@const hpx = h.count ? Math.max(3, (h.count / historyMaxCount) * 34) : 1}
						<rect
							x={i * bw + 1}
							y={40 - hpx}
							width={bw - 2}
							height={hpx}
							rx="1"
							fill={h.count ? crisisColor(h.crisis) : '#e2e8f0'}
							stroke={i === selectedRoundIndex ? '#0f172a' : 'none'}
							stroke-width="1.2"
							class="cursor-pointer"
							role="button"
							tabindex="0"
							aria-label={`round ${i}: ${h.count} messages`}
							onclick={() => onSelectRound(i)}
							onkeydown={(ev) => ev.key === 'Enter' && onSelectRound(i)}
						>
							<title
								>round {i} · {h.count} msgs{h.crisis != null
									? ` · crisis ${(h.crisis * 100).toFixed(0)}%`
									: ''}</title
							>
						</rect>
						{#if i === selectedRoundIndex}
							<text x={i * bw + bw / 2} y="49" text-anchor="middle" font-size="7"
								font-weight="700" fill="#0f172a">{i}</text>
						{/if}
					{/each}
				</svg>
				<p class="mt-0.5 text-[9px] text-slate-400">
					selection across 23 rounds · height = volume · color = crisis · click a bar to jump
				</p>
			</div>
		{/if}

		<div class="min-h-0 flex-1 space-y-1.5 overflow-auto p-2">
			{#each panelMessages as m (m.message_id)}
				<article class="rounded-md border border-slate-200 bg-white p-2 text-[11px]">
					<div class="mb-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
						<span
							class="h-2 w-2 rounded-full"
							style={`background:${colorByAgent[m.agent_id ?? ''] ?? UNKNOWN_AGENT_COLOR}`}
						></span>
						<strong class="text-slate-700">{agentShortName(m.agent_id ?? '')}</strong>
						<span>{(m.timestamp ?? '').slice(11, 16)}</span>
						<span class="text-slate-400">{channelLabel(m.channel ?? '')}</span>
					</div>
					<p class="leading-snug text-slate-700">{m.message}</p>
				</article>
			{/each}
		</div>
	</div>
</div>
