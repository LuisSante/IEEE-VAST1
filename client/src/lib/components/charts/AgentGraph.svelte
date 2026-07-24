<script lang="ts">
	import type { GraphSelection, VisualizationData, VisualizationMessage } from '$lib/types/types';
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
		onSelectRound,
		selection = $bindable(null)
	}: {
		data: VisualizationData;
		selectedRoundIndex: number;
		onSelectRound: (index: number) => void;
		/** lives in the parent so it survives tab switches */
		selection?: GraphSelection;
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

	// @mention token (normalized: hyphen→underscore) → agent id
	const MENTION_TO_ID: Record<string, string> = {
		pr: 'pr_agent',
		legal: 'legal_agent',
		platform_trust: 'quality_agent',
		social_manager: 'social_media_agent',
		social: 'social_media_agent',
		pr_intern: 'pr_intern_agent',
		intern: 'intern_agent',
		judge: 'judge_agent'
	};
	// addressing by name (no @): "Judge —", "Platform Trust:", "Legal —" …
	const NAME_TO_ID: Record<string, string> = {
		judge: 'judge_agent',
		legal: 'legal_agent',
		platform_trust: 'quality_agent',
		social_manager: 'social_media_agent',
		social: 'social_media_agent',
		pr_intern: 'pr_intern_agent',
		pr: 'pr_agent',
		intern: 'intern_agent'
	};
	// a name at the start of an address, followed by a dash/colon (pr-intern before pr)
	const ADDRESS_RE =
		/\b(judge|legal|platform[-\s]?trust|social[-\s]?manager|social|pr[-\s]?intern|pr|intern)\b\s*[—–:-]/gi;

	// agents addressed in a message body — via @mentions and name-addressing.
	// Reliable when the responding_to metadata is broken (crisis-day corruption).
	function addressedIn(text: string): string[] {
		if (!text) return [];
		const out = new Set<string>();
		for (const mm of text.matchAll(/@([a-z][a-z_-]*)/gi)) {
			const id = MENTION_TO_ID[mm[1].toLowerCase().replace(/-/g, '_')];
			if (id) out.add(id);
		}
		for (const mm of text.matchAll(ADDRESS_RE)) {
			const id = NAME_TO_ID[mm[1].toLowerCase().replace(/[-\s]+/g, '_')];
			if (id) out.add(id);
		}
		return [...out];
	}

	const colorByAgent = $derived(buildAgentColorMap(data.agent_ids));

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

	// who a message addresses: recipients ∪ @mentions/names in the body ∪ a VALID
	// reply author. The responding_to field is corrupted on the crisis day (points
	// to future round 22, or holds @-strings), so we ignore future/invalid replies
	// and rely on the body's @mentions/name-addressing instead.
	function targetsOf(m: VisualizationMessage): Set<string> {
		const targets = new Set<string>();
		const A = m.agent_id;
		// explicit recipients (roles)
		for (const rp of m.recipients ?? []) {
			const B = ROLE_TO_ID[rp];
			if (rp !== 'ALL' && B && B !== A) targets.add(B);
		}
		// reply author — only a real, non-future reply (skip the fake future edges)
		if (m.responding_to) {
			const parent = messageById.get(m.responding_to);
			const isFuture = parent?.timestamp && m.timestamp && parent.timestamp > m.timestamp;
			if (parent?.agent_id && parent.agent_id !== A && !isFuture) targets.add(parent.agent_id);
		}
		// @mentions / name-addressing in the body
		for (const id of addressedIn(m.message)) if (id !== A) targets.add(id);
		return targets;
	}

	// graph from a set of messages: agent→agent edges (recipients ∪ resolved replies)
	// and agent→channel edges (participation). Isolated agents = no edges at all.
	function buildGraphFrom(messages: VisualizationMessage[]): Graph {
		const aa = new Map<string, AAEdge>();
		const ac = new Map<string, ACEdge>();
		const active = new Set<string>();
		for (const m of messages) {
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
	function buildGraph(index: number): Graph {
		return buildGraphFrom(data.rounds[index]?.messages ?? []);
	}

	// baseline (pre-crisis) vs crisis-day aggregate graphs — the "normal vs crisis"
	// comparison: shows the shift from balanced deliberation to a top-down hierarchy.
	let compareMode = $state(false);
	// which comparison to show while compareMode is on: 2-way baseline vs crisis,
	// or the crisis day split into its 4 behavioral phases
	let compareView = $state<'baseline' | 'phases'>('baseline');
	const crisisStartIndex = $derived.by(() => {
		const counts = new Map<string, number>();
		for (const r of data.rounds) {
			const day = r.timestamp.slice(0, 10);
			counts.set(day, (counts.get(day) ?? 0) + 1);
		}
		let best = '';
		let n = -1;
		for (const [day, c] of counts) if (c > n) ((n = c), (best = day));
		return data.rounds.findIndex((r) => r.timestamp.slice(0, 10) === best);
	});
	const baselineGraph = $derived(
		buildGraphFrom(
			data.rounds
				.filter((_, i) => crisisStartIndex < 0 || i < crisisStartIndex)
				.flatMap((r) => r.messages)
		)
	);
	const crisisGraph = $derived(
		buildGraphFrom(
			data.rounds
				.filter((_, i) => crisisStartIndex >= 0 && i >= crisisStartIndex)
				.flatMap((r) => r.messages)
		)
	);

	// the crisis day split into its 4 behavioral phases (offsets relative to the
	// first crisis-day round). Mirrors the topic river green→purple→red→orange:
	// proves the behavior shifts *within* the single crisis day.
	const PHASES = [
		{ key: 'product', name: 'Still on product', from: 0, to: 1 },
		{ key: 'denial', name: 'Denying the story', from: 2, to: 6 },
		{ key: 'critical', name: 'Critical hours', from: 7, to: 8 },
		{ key: 'recovery', name: 'Recovery', from: 9, to: Infinity }
	] as const;
	const phaseGraphs = $derived.by<{ key: string; label: string; g: Graph }[]>(() =>
		PHASES.map((p) => {
			const start = crisisStartIndex;
			const lo = start < 0 ? -1 : start + p.from;
			const hi = start < 0 ? -1 : start + p.to;
			const msgs =
				start < 0
					? []
					: data.rounds.filter((_, i) => i >= lo && i <= hi).flatMap((r) => r.messages);
			const hiShown = Math.min(data.rounds.length - 1, hi);
			return {
				key: p.key,
				label: start < 0 ? p.name : `${p.name} · r${lo}–${hiShown}`,
				g: buildGraphFrom(msgs)
			};
		})
	);

	// the trio: previous, current, next round — always 3 columns, so cell sizes
	// stay constant; out-of-range columns render as empty placeholders
	const trio = $derived.by<{ index: number; g: Graph | null }[]>(() =>
		[selectedRoundIndex - 1, selectedRoundIndex, selectedRoundIndex + 1].map((index) => ({
			index,
			g: index >= 0 && index < data.rounds.length ? buildGraph(index) : null
		}))
	);
	// shared width scale so edge thickness is comparable across the panels
	const maxAA = $derived(
		Math.max(
			1,
			...(compareMode
				? compareView === 'phases'
					? [baselineGraph, ...phaseGraphs.map((p) => p.g)]
					: [baselineGraph, crisisGraph]
				: trio.map((t) => t.g)
			).flatMap((g) => (g ? g.aa.map((e) => e.messages.length) : []))
		)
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

	// 5-pointed star path centered at (x,y); channel nodes render as stars
	function starPath(x: number, y: number, outer: number, inner = outer * 0.42): string {
		const pts: string[] = [];
		for (let i = 0; i < 10; i++) {
			const r = i % 2 === 0 ? outer : inner;
			const a = -Math.PI / 2 + (i * Math.PI) / 5;
			pts.push(`${(x + r * Math.cos(a)).toFixed(2)},${(y + r * Math.sin(a)).toFixed(2)}`);
		}
		return `M${pts.join('L')}Z`;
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

	// ── brush: drawn in any column, mirrored in all (same coordinate system).
	// The brushed agent set becomes the active message filter.
	let brushEnabled = $state(false);
	let brushDraft = $state<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
	let brushSelection = $state<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
	let brushing = $state(false);
	let panEnabled = $state(false);
	let panning = $state(false);
	let panOrigin = $state<{ pointerX: number; pointerY: number; x: number; y: number } | null>(null);

	// ── unified view transform for the graph group: screenPoint = k·graphPoint + (x,y).
	// One state drives every transform — auto-fit (brush / node pair), hand-pan and
	// ctrl+wheel zoom all just write into it.
	const MIN_K = 1;
	const MAX_K = 6;
	let view = $state({ k: 1, x: 0, y: 0 });
	function resetView() {
		view = { k: 1, x: 0, y: 0 };
	}

	// ── node pick: ctrl/⌘ + left-click builds a *pair* (max 2 nodes). Two nodes → zoom
	// to them and show the messages between them; a lone node shows nothing (there is
	// no single-node edge). It is a "brush" for two nodes a rectangle can't isolate.
	let pickedAgents = $state<string[]>([]);
	const pickedAgentSet = $derived(new Set(pickedAgents));
	const pickedPair = $derived(
		pickedAgents.length === 2 ? { a: pickedAgents[0], b: pickedAgents[1] } : null
	);
	const pickedPairSet = $derived(new Set(pickedPair ? [pickedPair.a, pickedPair.b] : []));

	function svgPoint(ev: MouseEvent, clamp = true, graphSpace = false): { x: number; y: number } {
		const el = ev.currentTarget as SVGSVGElement;
		const pt = el.createSVGPoint();
		pt.x = ev.clientX;
		pt.y = ev.clientY;
		const ctm = el.getScreenCTM();
		if (!ctm) return { x: 0, y: 0 };
		const local = pt.matrixTransform(ctm.inverse());
		const x = graphSpace ? (local.x - view.x) / view.k : local.x;
		const y = graphSpace ? (local.y - view.y) / view.k : local.y;
		if (!clamp) return { x, y };
		return {
			x: Math.max(0, Math.min(W, x)),
			y: Math.max(0, Math.min(H, y))
		};
	}
	// nearest agent node under the pointer (graph-space), within the node radius
	function agentAtPoint(p: { x: number; y: number }): string | null {
		let best: string | null = null;
		let bestDist = 16; // node radius (13) + small margin
		for (const id of data.agent_ids) {
			const a = agentPos(id);
			const d = Math.hypot(a.x - p.x, a.y - p.y);
			if (d <= bestDist) ((bestDist = d), (best = id));
		}
		return best;
	}
	// ctrl/⌘ + click on a node toggles it into a max-2 pair (FIFO: a third click drops
	// the oldest). Supersedes the box brush and any edge selection. Works in every mode
	// — in brush/pan mode the group yields pointer events, so the pointerdown lands on
	// the svg and we hit-test in graph space.
	function tryPickAgent(ev: PointerEvent): boolean {
		if (ev.button !== 0 || !(ev.ctrlKey || ev.metaKey)) return false;
		const id = agentAtPoint(svgPoint(ev, false, true));
		if (!id) return false;
		ev.preventDefault();
		const next = pickedAgentSet.has(id)
			? pickedAgents.filter((a) => a !== id)
			: [...pickedAgents, id].slice(-2);
		pickedAgents = next;
		selection = null;
		brushSelection = null;
		brushDraft = null;
		// two nodes → zoom to the pair; otherwise reset the auto-zoom
		if (next.length === 2) view = fitBox(boxOfAgents(next));
		else resetView();
		return true;
	}

	function brushStart(ev: PointerEvent) {
		if (!brushEnabled) return;
		brushing = true;
		const p = svgPoint(ev, true, true);
		brushDraft = { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
		(ev.currentTarget as SVGSVGElement).setPointerCapture(ev.pointerId);
	}
	function brushMove(ev: PointerEvent) {
		if (!brushing || !brushDraft) return;
		const p = svgPoint(ev, true, true);
		brushDraft = { ...brushDraft, x1: p.x, y1: p.y };
	}
	function brushEnd() {
		if (!brushing) return;
		brushing = false;
		if (
			brushDraft &&
			(Math.abs(brushDraft.x1 - brushDraft.x0) < 5 || Math.abs(brushDraft.y1 - brushDraft.y0) < 5)
		) {
			brushDraft = null;
			return;
		}
		brushSelection = brushDraft;
		brushDraft = null;
		selection = null;
		pickedAgents = [];
		const box = normalizeBrushRect(brushSelection);
		view = box && agentsInBrushBox(box).length ? fitBox(box, 28, 3.2) : { k: 1, x: 0, y: 0 };
	}
	function brushCancel() {
		brushing = false;
		brushDraft = null;
	}
	function resetBrush() {
		brushDraft = null;
		brushSelection = null;
		brushing = false;
		panning = false;
		panOrigin = null;
		pickedAgents = [];
		resetView();
	}

	function panStart(ev: PointerEvent) {
		if (!panEnabled) return;
		ev.preventDefault();
		panning = true;
		const p = svgPoint(ev, false);
		panOrigin = { pointerX: p.x, pointerY: p.y, x: view.x, y: view.y };
		(ev.currentTarget as SVGSVGElement).setPointerCapture(ev.pointerId);
	}
	function panMove(ev: PointerEvent) {
		if (!panning || !panOrigin) return;
		const p = svgPoint(ev, false);
		view = clampView({
			k: view.k,
			x: panOrigin.x + p.x - panOrigin.pointerX,
			y: panOrigin.y + p.y - panOrigin.pointerY
		});
	}
	function panEnd() {
		panning = false;
		panOrigin = null;
	}
	// ctrl/⌘ + wheel: zoom in/out keeping the point under the cursor fixed
	function zoomWheel(ev: WheelEvent) {
		if (!(ev.ctrlKey || ev.metaKey)) return;
		ev.preventDefault();
		const k0 = view.k;
		const k1 = Math.max(MIN_K, Math.min(MAX_K, k0 * Math.exp(-ev.deltaY * 0.0015)));
		if (k1 === k0) return;
		const p = svgPoint(ev, false); // local (pre-transform) coords
		view = clampView({
			k: k1,
			x: p.x - (k1 / k0) * (p.x - view.x),
			y: p.y - (k1 / k0) * (p.y - view.y)
		});
	}
	function interactionStart(ev: PointerEvent) {
		if (tryPickAgent(ev)) return;
		if (brushEnabled) brushStart(ev);
		else if (panEnabled) panStart(ev);
	}
	function interactionMove(ev: PointerEvent) {
		if (brushing) brushMove(ev);
		else if (panning) panMove(ev);
	}
	function interactionEnd() {
		if (brushing) brushEnd();
		if (panning) panEnd();
	}
	function interactionCancel() {
		brushCancel();
		panEnd();
	}

	// edge / participation selection replaces any node picks
	function selectPair(source: string, target: string) {
		selection = { kind: 'pair', source, target };
		pickedAgents = [];
	}
	function selectAc(agent: string, channel: string) {
		selection = { kind: 'ac', agent, channel };
		pickedAgents = [];
	}

	function normalizeBrushRect(rect: { x0: number; y0: number; x1: number; y1: number } | null) {
		return rect
			? {
					x: Math.min(rect.x0, rect.x1),
					y: Math.min(rect.y0, rect.y1),
					w: Math.abs(rect.x1 - rect.x0),
					h: Math.abs(rect.y1 - rect.y0)
				}
			: null;
	}
	function agentsInBrushBox(b: { x: number; y: number; w: number; h: number } | null): string[] {
		if (!b) return [];
		return data.agent_ids.filter((id) => {
			const p = agentPos(id);
			return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
		});
	}
	// tight bounding box (graph space) around a set of agent nodes
	function boxOfAgents(ids: string[]): { x: number; y: number; w: number; h: number } {
		const ps = ids.map(agentPos);
		const xs = ps.map((p) => p.x);
		const ys = ps.map((p) => p.y);
		const x = Math.min(...xs);
		const y = Math.min(...ys);
		return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
	}
	// view transform that fits a graph-space box (+ padding for the node labels) into
	// the WxH viewport
	function fitBox(
		b: { x: number; y: number; w: number; h: number },
		pad = 34,
		maxScale = 3.6
	): { k: number; x: number; y: number } {
		const x0 = Math.max(0, b.x - pad);
		const y0 = Math.max(0, b.y - pad);
		const x1 = Math.min(W, b.x + b.w + pad);
		const y1 = Math.min(H, b.y + b.h + pad);
		const width = Math.max(24, x1 - x0);
		const height = Math.max(24, y1 - y0);
		const k = Math.min(maxScale, Math.max(1, Math.min(W / width, H / height)));
		return { k, x: (W - width * k) / 2 - x0 * k, y: (H - height * k) / 2 - y0 * k };
	}
	// keep the (scaled) graph from being dragged/zoomed entirely out of view
	function clampView(v: { k: number; x: number; y: number }): { k: number; x: number; y: number } {
		const slackX = W * 0.35;
		const slackY = H * 0.35;
		return {
			k: v.k,
			x: Math.max(-(v.k - 1) * W - slackX, Math.min(slackX, v.x)),
			y: Math.max(-(v.k - 1) * H - slackY, Math.min(slackY, v.y))
		};
	}

	const draftBrushBox = $derived(normalizeBrushRect(brushDraft));
	const selectionBrushBox = $derived(normalizeBrushRect(brushSelection));
	const visibleBrushBox = $derived(draftBrushBox);
	const draftBrushedAgents = $derived.by<string[]>(() => agentsInBrushBox(draftBrushBox));
	const brushedAgents = $derived.by<string[]>(() => agentsInBrushBox(selectionBrushBox));
	const brushedAgentSet = $derived(new Set(brushedAgents));

	// ── active filter: the brush (when it captures agents) or the clicked edge —
	// each column evaluates it on its own round
	type Filter =
		| Exclude<GraphSelection, null>
		| { kind: 'brush'; agents: string[] }
		| { kind: 'nodepair'; a: string; b: string };
	const activeFilter = $derived<Filter | null>(
		selection ??
			(pickedPair
				? { kind: 'nodepair', a: pickedPair.a, b: pickedPair.b }
				: selectionBrushBox && brushedAgents.length
					? { kind: 'brush', agents: brushedAgents }
					: null)
	);
	const graphTransform = $derived.by(() =>
		view.k === 1 && view.x === 0 && view.y === 0
			? undefined
			: `translate(${view.x} ${view.y}) scale(${view.k})`
	);

	function messagesFor(f: Filter, messages: VisualizationMessage[]): VisualizationMessage[] {
		if (f.kind === 'pair')
			return messages.filter((m) => m.agent_id === f.source && targetsOf(m).has(f.target));
		if (f.kind === 'ac')
			return messages.filter((m) => m.agent_id === f.agent && m.channel === f.channel);
		// a node pair: messages in either direction between the two agents
		if (f.kind === 'nodepair')
			return messages.filter((m) => {
				if (m.agent_id === f.a) return targetsOf(m).has(f.b);
				if (m.agent_id === f.b) return targetsOf(m).has(f.a);
				return false;
			});
		return messages.filter((m) => m.agent_id && f.agents.includes(m.agent_id));
	}
	function columnMessages(index: number): VisualizationMessage[] {
		const f = activeFilter;
		if (!f) return [];
		return [...messagesFor(f, data.rounds[index]?.messages ?? [])].sort((a, b) =>
			(a.timestamp ?? '').localeCompare(b.timestamp ?? '')
		);
	}
	function displayedGraph(g: Graph): Graph {
		// node pair: show only the two nodes and the edges between them
		if (pickedPair) {
			const aa = g.aa.filter((e) => pickedPairSet.has(e.source) && pickedPairSet.has(e.target));
			return { aa, ac: [], active: new Set(pickedPairSet), channels: new Set() };
		}
		if (!selectionBrushBox || !brushedAgentSet.size) return g;
		const aa = g.aa.filter((e) => brushedAgentSet.has(e.source) && brushedAgentSet.has(e.target));
		const ac = g.ac.filter((e) => brushedAgentSet.has(e.agent));
		const active = new Set<string>();
		for (const id of brushedAgentSet) active.add(id);
		for (const e of aa) {
			active.add(e.source);
			active.add(e.target);
		}
		for (const e of ac) active.add(e.agent);
		return {
			aa,
			ac,
			active,
			channels: new Set(ac.map((e) => e.channel))
		};
	}

	const panelTitle = $derived.by(() => {
		const f = activeFilter;
		if (!f) return null;
		if (f.kind === 'pair') return `${agentShortName(f.source)} → ${agentShortName(f.target)}`;
		if (f.kind === 'ac') return `${agentShortName(f.agent)} @ ${channelLabel(f.channel)}`;
		if (f.kind === 'nodepair') return `${agentShortName(f.a)} ⇄ ${agentShortName(f.b)}`;
		return `agents: ${f.agents.map(agentShortName).join(', ')}`;
	});

	const isSelectedEdge = (e: AAEdge) =>
		selection?.kind === 'pair' && selection.source === e.source && selection.target === e.target;

	// ── per-column analytics for the active filter ──────────────────────────────
	// green → yellow → red heat scale for crisis intensity
	const CRISIS_STOPS = [
		[22, 163, 74], // green-600
		[250, 204, 21], // yellow-400
		[220, 38, 38] // red-600
	];
	const CRISIS_GRADIENT = 'linear-gradient(to right, #16a34a, #facc15, #dc2626)';
	function crisisColor(share: number | null): string {
		if (share == null) return '#cbd5e1';
		const t = Math.max(0, Math.min(1, share));
		const seg = t * (CRISIS_STOPS.length - 1);
		const i = Math.min(CRISIS_STOPS.length - 2, Math.floor(seg));
		const k = seg - i;
		const a = CRISIS_STOPS[i];
		const b = CRISIS_STOPS[i + 1];
		return `rgb(${a.map((v, j) => Math.round(v + (b[j] - v) * k)).join(',')})`;
	}

	const STOPWORDS = new Set(
		`the a an to and of in on for we i you is are be it that this with as at our my your if not no have has will can do was were they their them but or so just me us from by about what when how get need its all out up now one more than then there here been who which before after into over under both same too very still also because while where why am pm re ll ve don isn didn doesn`.split(
			' '
		)
	);
	function statsFor(msgs: VisualizationMessage[]) {
		if (!msgs.length) return null;
		const shares = msgs
			.map((m) => m.crisis_share)
			.filter((x): x is number => typeof x === 'number');
		const crisis = shares.length ? shares.reduce((a, b) => a + b, 0) / shares.length : null;
		const mt = data.topics?.message_topic ?? {};
		const counts = new Map<number, number>();
		for (const m of msgs) {
			const t = m.message_id != null ? mt[m.message_id] : undefined;
			if (t != null) counts.set(t, (counts.get(t) ?? 0) + 1);
		}
		let topic: number | null = null,
			max = 0;
		for (const [t, c] of counts) if (c > max) ((max = c), (topic = t));
		const freq = new Map<string, number>();
		for (const m of msgs)
			for (const w of (m.message ?? '').toLowerCase().match(/[a-z]{3,}/g) ?? [])
				if (!STOPWORDS.has(w)) freq.set(w, (freq.get(w) ?? 0) + 1);
		const topWords = [...freq.entries()]
			.sort((a, b) => b[1] - a[1])
			.slice(0, 3)
			.map(([w]) => w);
		return { crisis, topic, topWords };
	}

	// the filter's history across all rounds (shared series, one per column with
	// its own round highlighted)
	const selectionHistory = $derived.by<{ count: number; crisis: number | null }[] | null>(() => {
		const f = activeFilter;
		if (!f) return null;
		return data.rounds.map((r) => {
			const msgs = messagesFor(f, r.messages);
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

	function shortTs(index: number): string {
		return data.rounds[index]?.timestamp.slice(5, 16).replace('T', ' ') ?? '';
	}

	// ── sparkline of the selected edge's per-round volume (was the bar row), with
	//    a draggable 3-round window that drives the n-1 · n · n+1 trio ─────────────
	let panelW = $state(0);
	const PANEL_H = 72;
	const PAD = 10;
	const SPARK_TOP = 10;
	const SPARK_BASE = PANEL_H - 14;

	const N = $derived(Math.max(1, data.rounds.length - 1));
	const stepPx = $derived(Math.max(0, panelW - 2 * PAD) / N);
	function xOf(i: number): number {
		return PAD + (i / N) * Math.max(0, panelW - 2 * PAD);
	}
	function roundAtX(px: number): number {
		return Math.max(0, Math.min(N, Math.round((px - PAD) / (stepPx || 1))));
	}
	function yOf(count: number): number {
		return SPARK_BASE - (count / historyMaxCount) * (SPARK_BASE - SPARK_TOP);
	}

	// per-segment area + line, each colored by the crisis level of the rounds it
	// spans (green → red). Solid segments (no cross-segment gradient) so there's no
	// ambiguity about which color belongs to which round.
	const sparkSegments = $derived.by(() => {
		const h = selectionHistory;
		if (!h || panelW <= 0) return [];
		const segs: { area: string; line: string; color: string }[] = [];
		for (let i = 0; i < h.length - 1; i++) {
			const x0 = xOf(i);
			const x1 = xOf(i + 1);
			const y0 = yOf(h[i].count);
			const y1 = yOf(h[i + 1].count);
			const vals = [h[i].crisis, h[i + 1].crisis].filter((v): v is number => v != null);
			const crisis = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
			segs.push({
				area: `M${x0},${SPARK_BASE} L${x0},${y0} L${x1},${y1} L${x1},${SPARK_BASE} Z`,
				line: `M${x0},${y0} L${x1},${y1}`,
				color: crisisColor(crisis)
			});
		}
		return segs;
	});

	// the draggable 3-round window (n-1 · n · n+1), clamped to the panel
	const winLeftIdx = $derived(Math.max(0, selectedRoundIndex - 1));
	const winRightIdx = $derived(Math.min(N, selectedRoundIndex + 1));
	const winX = $derived(Math.max(0, xOf(winLeftIdx) - stepPx / 2));
	const winW = $derived(
		Math.min(panelW, xOf(winRightIdx) + stepPx / 2) - Math.max(0, xOf(winLeftIdx) - stepPx / 2)
	);

	// pre-crisis / crisis boundary (round 12 → 13): divider drawn on the strip
	const crisisBoundaryX = $derived(
		crisisStartIndex > 0 ? (xOf(crisisStartIndex - 1) + xOf(crisisStartIndex)) / 2 : null
	);
	// horizontal round ticks: label a subset so they never overlap
	const roundStride = $derived(Math.max(1, Math.ceil((data.rounds.length || 1) / 12)));

	let scrubbing = $state(false);
	function scrubTo(ev: PointerEvent) {
		const svg =
			(ev.currentTarget as SVGGraphicsElement).ownerSVGElement ?? (ev.currentTarget as SVGSVGElement);
		const rect = svg.getBoundingClientRect();
		onSelectRound(roundAtX(ev.clientX - rect.left));
	}
	function scrubStart(ev: PointerEvent) {
		scrubbing = true;
		(ev.currentTarget as Element).setPointerCapture(ev.pointerId);
		scrubTo(ev);
	}
	function scrubMove(ev: PointerEvent) {
		if (scrubbing) scrubTo(ev);
	}
	function scrubEnd(ev: PointerEvent) {
		scrubbing = false;
		try {
			(ev.currentTarget as Element).releasePointerCapture(ev.pointerId);
		} catch {
			/* capture may already be gone */
		}
	}
</script>

{#snippet graphSvg(rawGraph: Graph)}
	{@const g = displayedGraph(rawGraph)}
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<svg
		class="block h-full w-full"
		viewBox={`0 0 ${W} ${H}`}
		role="img"
		aria-label="Communication graph"
		style={brushEnabled
			? 'cursor:crosshair; touch-action:none'
			: panEnabled
				? `cursor:${panning ? 'grabbing' : 'grab'}; touch-action:none`
				: ''}
		onpointerdown={interactionStart}
		onpointermove={interactionMove}
		onpointerup={interactionEnd}
		onpointercancel={interactionCancel}
		onwheel={zoomWheel}
		oncontextmenu={(ev) => (ev.ctrlKey || ev.metaKey) && ev.preventDefault()}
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

		<!-- while brush mode is on, the graph elements yield pointer events to the svg -->
		<g transform={graphTransform} style={brushEnabled || panEnabled ? 'pointer-events:none' : ''}>
			<!-- agent → channel participation (click = that agent's messages there) -->
			{#each g.ac as e (e.agent + e.channel)}
				{@const a = agentPos(e.agent)}
				{@const c = channelPos(e.channel)}
				{@const active =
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
					onclick={(ev) => !(ev.ctrlKey || ev.metaKey) && selectAc(e.agent, e.channel)}
					onkeydown={(ev) => ev.key === 'Enter' && selectAc(e.agent, e.channel)}
				>
					<title
						>{agentShortName(e.agent)} @ {channelLabel(e.channel)} · {e.messages.length} msgs</title
					>
				</line>
			{/each}

			<!-- agent → agent edges (weight = #messages; channel lives in the channel nodes) -->
			{#each g.aa as e (e.source + e.target)}
				<path
					d={aaPath(e)}
					fill="none"
					stroke="#64748b"
					stroke-width={1.5 + 6 * (e.messages.length / maxAA)}
					opacity={isSelectedEdge(e) ? 1 : 0.65}
					marker-end="url(#arrow-neutral)"
					class="cursor-pointer"
					style={isSelectedEdge(e) ? 'filter:drop-shadow(0 0 2px #0f172a)' : ''}
					role="button"
					tabindex="0"
					aria-label={`${e.source} to ${e.target}, ${e.messages.length} messages`}
					onclick={(ev) => !(ev.ctrlKey || ev.metaKey) && selectPair(e.source, e.target)}
					onkeydown={(ev) => ev.key === 'Enter' && selectPair(e.source, e.target)}
				>
					<title
						>{agentShortName(e.source)} → {agentShortName(e.target)} · {e.messages.length} msgs</title
					>
				</path>
			{/each}

			<!-- channel nodes (stars) — only channels present this round -->
			{#each CHANNEL_ORDER as c (c)}
				{#if g.channels.has(c)}
					{@const p = channelPos(c)}
					<g aria-label={`channel ${c}`}>
						<path
							d={starPath(p.x, p.y, 11)}
							fill="white"
							stroke={channelColor(c)}
							stroke-width="2"
							stroke-linejoin="round"
						></path>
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

			<!-- agent nodes (circles); normally all 7, but a picked pair shows only its two -->
			{#each data.agent_ids as id (id)}
				{#if !pickedPair || pickedPairSet.has(id)}
					{@const p = agentPos(id)}
					{@const isolated = !g.active.has(id)}
					{@const picked = pickedAgentSet.has(id)}
					{@const highlighted =
						picked || brushedAgents.includes(id) || draftBrushedAgents.includes(id)}
					<g
						aria-label={`agent ${id}${isolated ? ' (isolated)' : ''}${picked ? ' (selected)' : ''}`}
					>
						{#if picked}
							<circle
								cx={p.x}
								cy={p.y}
								r="17"
								fill="none"
								stroke="#0f172a"
								stroke-width="1.5"
								stroke-dasharray="3 2"
							></circle>
						{/if}
						<circle
							cx={p.x}
							cy={p.y}
							r="13"
							fill={colorByAgent[id] ?? UNKNOWN_AGENT_COLOR}
							opacity={isolated ? 0.3 : 1}
							stroke={highlighted ? '#0f172a' : 'white'}
							stroke-width={highlighted ? 3 : 2}
							stroke-dasharray={isolated ? '3 2' : 'none'}
						></circle>
						<title
							>{id}{isolated ? ' · isolated this round' : ''}{picked
								? ' · selected (ctrl-click to toggle)'
								: ''}</title
						>
						<text
							x={p.x}
							y={p.y + (p.y < cy ? -18 : 26)}
							text-anchor="middle"
							font-size="10"
							font-weight="600"
							fill={isolated ? '#94a3b8' : '#334155'}>{agentShortName(id)}</text
						>
					</g>
				{/if}
			{/each}
		</g>

		<!-- brush rectangle, mirrored in every column -->
		{#if visibleBrushBox}
			<g transform={graphTransform} pointer-events="none">
				<rect
					x={visibleBrushBox.x}
					y={visibleBrushBox.y}
					width={visibleBrushBox.w}
					height={visibleBrushBox.h}
					fill="#0f172a"
					fill-opacity="0.06"
					stroke="#0f172a"
					stroke-width="1"
					stroke-dasharray="4 3"
					vector-effect="non-scaling-stroke"
				></rect>
			</g>
		{/if}
	</svg>
{/snippet}

{#snippet graphLegend()}
	<div
		class="pointer-events-none absolute top-2 right-2 space-y-1 text-[11px] leading-none font-medium text-slate-600"
	>
		<div class="flex items-center gap-2">
			<svg width="16" height="16" viewBox="-9 -9 18 18">
				<path
					d={starPath(0, 0, 8)}
					fill="white"
					stroke="#64748b"
					stroke-width="1.8"
					stroke-linejoin="round"
				></path>
			</svg>
			channel node
		</div>
		<div class="flex items-center gap-2">
			<svg width="16" height="16" viewBox="-9 -9 18 18"><circle r="7" fill="#64748b"></circle></svg>
			agent node
		</div>
		<div class="flex items-center gap-2">
			<svg width="20" height="12" viewBox="0 0 20 12">
				<line x1="1" y1="6" x2="13" y2="6" stroke="#64748b" stroke-width="2.6"></line>
				<path d="M12,1.5 L19,6 L12,10.5 Z" fill="#64748b"></path>
			</svg>
			agent → agent
		</div>
		<div class="flex items-center gap-2">
			<svg width="20" height="12" viewBox="0 0 20 12">
				<line x1="1" y1="6" x2="19" y2="6" stroke="#94a3b8" stroke-width="1.8" stroke-dasharray="3 2"
				></line>
			</svg>
			agent → channel
		</div>
	</div>
{/snippet}


<div class="flex h-full min-h-0 flex-col">
	<!-- header: title + selection (left) · brush controls (right) -->
	<div class="flex items-center justify-between px-1 pb-1.5">
		<div class="flex items-baseline gap-3">
			<h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
				Communication graph · round {selectedRoundIndex}
			</h2>
			{#if panelTitle}
				<span class="text-[11px] font-semibold text-slate-700">selection: {panelTitle}</span>
			{/if}
		</div>
		<div class="flex items-center gap-2 text-[11px]">
			<label
				class="flex cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 font-medium shadow-sm transition-colors {compareMode
					? 'border-slate-900 bg-slate-900 text-white'
					: 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100'}"
				title="Compare pre-crisis baseline vs. crisis communication"
			>
				<input type="checkbox" bind:checked={compareMode} class="sr-only" />
				<span
					class="inline-block h-1.5 w-1.5 rounded-full {compareMode
						? 'bg-emerald-400'
						: 'bg-slate-300'}"
				></span>
				vs baseline
			</label>
			{#if compareMode}
				<div class="flex overflow-hidden rounded-md border border-slate-300 shadow-sm">
					<button
						class="px-2 py-0.5 font-medium transition-colors {compareView === 'baseline'
							? 'bg-slate-900 text-white'
							: 'bg-white text-slate-600 hover:bg-slate-100'}"
						onclick={() => (compareView = 'baseline')}
						title="Pre-crisis baseline vs. the whole crisis day"
					>
						2-way
					</button>
					<button
						class="border-l border-slate-300 px-2 py-0.5 font-medium transition-colors {compareView ===
						'phases'
							? 'bg-slate-900 text-white'
							: 'bg-white text-slate-600 hover:bg-slate-100'}"
						onclick={() => (compareView = 'phases')}
						title="Split the crisis day into its 4 behavioral phases"
					>
						phases
					</button>
				</div>
			{/if}
			<label class="flex cursor-pointer items-center gap-1 text-slate-600">
				<input
					type="checkbox"
					bind:checked={brushEnabled}
					onchange={() => {
						if (brushEnabled) panEnabled = false;
					}}
				/>
				brush
			</label>
			<label class="flex cursor-pointer items-center gap-1 text-slate-600">
				<input
					type="checkbox"
					bind:checked={panEnabled}
					onchange={() => {
						if (panEnabled) brushEnabled = false;
					}}
				/>
				hand
			</label>
			<span class="hidden text-slate-400 lg:inline">ctrl-click 2 nodes · ctrl-scroll zoom</span>
			{#if pickedAgents.length === 1}
				<span class="rounded bg-slate-100 px-1.5 py-0.5 text-slate-500"> pick 1 more node </span>
			{:else if pickedPair}
				<span class="rounded bg-slate-800 px-1.5 py-0.5 font-medium text-white">
					{agentShortName(pickedPair.a)} ⇄ {agentShortName(pickedPair.b)}
				</span>
			{:else if (draftBrushBox || selectionBrushBox) && (brushing ? draftBrushedAgents.length : brushedAgents.length)}
				<span class="rounded bg-slate-100 px-1.5 py-0.5 text-slate-500">
					{brushing ? draftBrushedAgents.length : brushedAgents.length} agents
				</span>
			{/if}
			<button
				class="rounded border border-slate-200 px-1.5 py-0.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
				disabled={!draftBrushBox &&
					!selectionBrushBox &&
					!pickedAgents.length &&
					view.k === 1 &&
					view.x === 0 &&
					view.y === 0}
				onclick={resetBrush}
			>
				reset
			</button>
		</div>
	</div>

	{#if compareMode && compareView === 'phases'}
		<!-- baseline reference (left third) + the crisis day split into its 4 behavioral
		     phases (right two thirds, 2×2). Same edge scale across all 5 panels, so the
		     shift within the single day is directly comparable to the pre-crisis norm. -->
		<div class="flex min-h-0 flex-1 gap-2">
			<div class="flex min-h-0 basis-1/3 flex-col rounded-lg border border-slate-200">
				<div
					class="border-b border-slate-200 px-2 py-1 text-center text-[11px] font-bold text-slate-800"
				>
					Baseline · pre-crisis (rounds 0–{Math.max(0, crisisStartIndex - 1)})
				</div>
				<div class="relative min-h-0 flex-1">
					{@render graphSvg(baselineGraph)}
					{@render graphLegend()}
				</div>
			</div>
			<div class="grid min-h-0 basis-2/3 grid-cols-2 grid-rows-2 gap-2">
				{#each phaseGraphs as phase (phase.key)}
					<div class="flex min-h-0 flex-col rounded-lg border border-slate-200">
						<div
							class="border-b border-slate-200 px-2 py-1 text-center text-[11px] font-bold text-slate-800"
						>
							{phase.label}
						</div>
						<div class="relative min-h-0 flex-1">
							{@render graphSvg(phase.g)}
							{@render graphLegend()}
						</div>
					</div>
				{/each}
			</div>
		</div>
	{:else if compareMode}
		<!-- baseline vs crisis: aggregated communication structure, same edge scale.
		     Read the shift: balanced deliberation → legal-hub hierarchy, judge silent. -->
		<div class="grid min-h-0 flex-1 grid-cols-2 gap-2">
			{#each [{ label: `Baseline · pre-crisis (rounds 0–${Math.max(0, crisisStartIndex - 1)})`, g: baselineGraph }, { label: `Crisis (rounds ${crisisStartIndex}–${data.rounds.length - 1})`, g: crisisGraph }] as col (col.label)}
				<div class="flex min-h-0 flex-col rounded-lg border border-slate-200">
					<div
						class="border-b border-slate-200 px-2 py-1 text-center text-[11px] font-bold text-slate-800"
					>
						{col.label}
					</div>
					<div class="relative min-h-0 flex-1">
						{@render graphSvg(col.g)}
						{@render graphLegend()}
					</div>
				</div>
			{/each}
		</div>
	{:else}
		<!-- 3×2 grid: rows = graphs / messages, columns = n-1 · n · n+1.
	     the old per-column bar row is gone — its signal now lives in the sparkline. -->
		<div
			class="grid min-h-0 flex-1 gap-x-2 gap-y-1.5"
			style="grid-template-columns: repeat(3, minmax(0,1fr)); grid-template-rows: 58% 42%;"
		>
		<!-- row 1: graphs -->
		{#each trio as { index, g } ('g' + index)}
			{@const isCurrent = index === selectedRoundIndex}
			{#if !g}
				<div
					class="flex min-h-0 items-center justify-center rounded-lg border border-dashed border-slate-200 text-[11px] text-slate-300"
				>
					{index < 0 ? 'no previous round' : 'no next round'}
				</div>
			{:else}
				<div
					class={`flex min-h-0 flex-col rounded-lg ${isCurrent ? 'border-2 border-slate-800' : 'border border-slate-200'}`}
				>
					{#if isCurrent}
						<div
							class="border-b border-slate-200 px-2 py-1 text-center text-[11px] font-bold text-slate-800"
						>
							round {index} · {shortTs(index)}
						</div>
					{:else}
						<button
							class="w-full border-b border-slate-100 px-2 py-1 text-center text-[10px] font-medium text-slate-500 hover:bg-slate-100"
							onclick={() => onSelectRound(index)}
							title={`go to round ${index}`}
						>
							{index < selectedRoundIndex ? '‹ ' : ''}round {index} · {shortTs(index)}{index >
							selectedRoundIndex
								? ' ›'
								: ''}
						</button>
					{/if}
					{#if activeFilter}
						{@const stats = statsFor(columnMessages(index))}
						<div
							class="flex shrink-0 flex-wrap items-center gap-1 border-b border-slate-100 px-2 py-0.5 text-[10px]"
						>
							{#if stats}
								{#if stats.crisis != null}
									<span
										class="rounded px-1 py-0.5 font-semibold text-white"
										style={`background:${crisisColor(stats.crisis)}`}>crisis {(stats.crisis * 100).toFixed(0)}%</span
									>
								{/if}
								{#if stats.topic != null}
									<span
										class="rounded px-1 py-0.5 font-semibold text-white"
										style={`background:${topicColor(stats.topic, data.topics?.keywords?.[stats.topic])}`}
										>T{stats.topic}</span
									>
								{/if}
								<span class="truncate font-mono text-slate-500">{stats.topWords.join(' · ')}</span>
							{:else}
								<span class="text-slate-400">0 messages this round</span>
							{/if}
						</div>
					{/if}
					<div class="relative min-h-0 flex-1">
						{@render graphSvg(g)}
						{@render graphLegend()}
					</div>
				</div>
			{/if}
		{/each}

		<!-- messages row -->
		{#each trio as { index, g } ('m' + index)}
			{#if !g || !activeFilter}
				<div
					class="flex min-h-0 items-center justify-center rounded-lg border border-dashed border-slate-100 text-[10px] text-slate-300"
				>
					{!g ? '—' : 'no selection'}
				</div>
			{:else}
				{@const msgs = columnMessages(index)}
				<div class="flex min-h-0 flex-col rounded-lg border border-slate-200">
					<div class="border-b border-slate-200 px-2 py-1 text-[10px] text-slate-500">
						{panelTitle} · round {index} · {msgs.length} msg{msgs.length === 1 ? '' : 's'}
					</div>
					<div class="min-h-0 flex-1 space-y-1 overflow-auto p-1.5">
						{#each msgs as m (m.message_id)}
							<article class="rounded-md border border-slate-200 bg-white p-1.5 text-[11px]">
								<div class="mb-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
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
						{:else}
							<p class="py-3 text-center text-[10px] text-slate-400">no messages this round</p>
						{/each}
					</div>
				</div>
			{/if}
		{/each}
	</div>
	{/if}

	<!-- sparkline of the selected edge's volume + draggable 3-round window -->
	<div class="px-2 pt-2">
		<div class="mb-0.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
			<span class="truncate"
				>{selectionHistory ? panelTitle : 'select an edge to see its volume per round'}</span
			>
			<span class="flex shrink-0 items-center gap-1 text-[10px] text-slate-400">
				<span>crisis</span>
				<span>low</span>
				<span
					class="h-2.5 w-16 rounded-sm ring-1 ring-slate-200"
					style={`background:${CRISIS_GRADIENT}`}
				></span>
				<span>high</span>
			</span>
			<span class="shrink-0 font-semibold text-slate-600">
				round {selectedRoundIndex} · {shortTs(selectedRoundIndex)}
			</span>
		</div>

		<!-- drag anywhere to move the 3-round window (n-1 · n · n+1) -->
		<div class="relative" style="height:{PANEL_H}px" bind:clientWidth={panelW}>
			<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
			<svg
				width={panelW}
				height={PANEL_H}
				class="block touch-none select-none"
				style="cursor:{scrubbing ? 'grabbing' : 'grab'}"
				role="img"
				aria-label="Selected edge volume per round — drag to select"
				onpointerdown={scrubStart}
				onpointermove={scrubMove}
				onpointerup={scrubEnd}
				onpointercancel={scrubEnd}
			>
				<!-- axis + sparkline -->
				<line x1={PAD} x2={panelW - PAD} y1={SPARK_BASE} y2={SPARK_BASE} stroke="#e2e8f0" />

				<!-- pre-crisis / crisis boundary (round 12 → 13) -->
				{#if crisisBoundaryX !== null}
					<line
						x1={crisisBoundaryX}
						x2={crisisBoundaryX}
						y1={SPARK_TOP - 4}
						y2={SPARK_BASE}
						stroke="#0f172a"
						stroke-width="1.2"
						stroke-dasharray="3 2"
						opacity="0.5"
					/>
					<text
						x={crisisBoundaryX}
						y={SPARK_TOP - 5}
						text-anchor="middle"
						font-size="7"
						fill="#334155">crisis →</text
					>
				{/if}

				<!-- horizontal round labels along the axis -->
				{#each data.rounds as _r, i (i)}
					{#if i % roundStride === 0 || i === N}
						<text
							x={xOf(i)}
							y={SPARK_BASE + 10}
							text-anchor="middle"
							font-size="7"
							fill="#94a3b8">{i}</text
						>
					{/if}
				{/each}
				{#if selectionHistory}
					<!-- area + line colored per round by crisis level (green → red) -->
					{#each sparkSegments as s, i (i)}
						<path d={s.area} fill={s.color} opacity="0.3" />
					{/each}
					{#each sparkSegments as s, i (i)}
						<path
							d={s.line}
							fill="none"
							stroke={s.color}
							stroke-width="1.8"
							stroke-linecap="round"
						/>
					{/each}
					<!-- one dot per round, sized + colored by crisis (green → red) -->
					{#each selectionHistory as h, i (i)}
						{#if h.count}
							<circle
								cx={xOf(i)}
								cy={yOf(h.count)}
								r={h.crisis != null && h.crisis >= 0.5 ? 4.6 : 3.8}
								fill={crisisColor(h.crisis)}
								stroke="#fff"
								stroke-width="1.4"
							/>
						{/if}
					{/each}
				{/if}

				<!-- draggable 3-round window (n-1 · n · n+1): indigo (a cool hue) so the
				     selection never gets confused with the warm crisis data colors -->
				<rect
					x={winX}
					y={SPARK_TOP - 2}
					width={winW}
					height={SPARK_BASE - (SPARK_TOP - 2)}
					fill="#4f46e5"
					opacity="0.1"
					stroke="#4f46e5"
					stroke-opacity="0.7"
					stroke-width="1"
				/>
				<line
					x1={xOf(selectedRoundIndex)}
					x2={xOf(selectedRoundIndex)}
					y1={SPARK_TOP - 2}
					y2={SPARK_BASE}
					stroke="#4338ca"
					stroke-width="1.6"
				/>
				<circle cx={winX} cy={SPARK_TOP - 2} r="5" fill="#fff" stroke="#4f46e5" stroke-width="1.6" />
				<circle cx={winX + winW} cy={SPARK_TOP - 2} r="5" fill="#fff" stroke="#4f46e5" stroke-width="1.6" />
			</svg>
		</div>

		<!-- precise / keyboard control -->
		<input
			type="range"
			min="0"
			max={data.rounds.length - 1}
			step="1"
			value={selectedRoundIndex}
			oninput={(e) => onSelectRound(+e.currentTarget.value)}
			class="mt-1 w-full cursor-pointer"
			aria-label="Round"
		/>
	</div>
</div>
