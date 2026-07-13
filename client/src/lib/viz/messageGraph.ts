import { isPublicChannel } from '$lib/constants';
import type { VisualizationData } from '$lib/types/types';

export interface MessageGraphNode {
	id: string;
	agent: string;
	laneIndex: number;
	channel: string;
	timestamp: string;
	isPublic: boolean;
	linked: boolean;
	contentSentiment: number | null;
	internalSentiment: number | null;
	x: number;
	y: number;
}

export interface MessageGraphLink {
	x1: number;
	y1: number;
	x2: number;
	y2: number;
	srcChannel: string;
	tgtChannel: string;
	/** reply that produced a public FleX post (target is public) */
	toPublic: boolean;
}

export interface MessageGraphLane {
	agent: string;
	index: number;
	y: number;
}

export interface MessageGraphAxisTick {
	x: number;
	label: string;
}

export interface MessageGraph {
	lanes: MessageGraphLane[];
	nodes: MessageGraphNode[];
	links: MessageGraphLink[];
	ticks: MessageGraphAxisTick[];
	replyCount: number;
	innerLeft: number;
	innerRight: number;
	innerTop: number;
	innerBottom: number;
}

export const GRAPH_MARGIN = { top: 12, right: 16, bottom: 22, left: 74 };

function minuteLabel(ms: number): string {
	// format from local components — avoids the UTC shift of toISOString()
	const d = new Date(ms);
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Storyline layout for the selected round: X = message time, Y = one lane per
 *  agent, edges = responding_to. Deterministic — no force simulation. Each node
 *  and link carries its channel so the view can be filtered by the channel menu. */
export function buildMessageGraph(
	data: VisualizationData,
	roundIndex: number,
	width: number,
	height: number
): MessageGraph {
	const innerLeft = GRAPH_MARGIN.left;
	const innerRight = width - GRAPH_MARGIN.right;
	const innerTop = GRAPH_MARGIN.top;
	const innerBottom = height - GRAPH_MARGIN.bottom;

	const empty: MessageGraph = {
		lanes: [],
		nodes: [],
		links: [],
		ticks: [],
		replyCount: 0,
		innerLeft,
		innerRight,
		innerTop,
		innerBottom
	};

	const round = data.rounds[roundIndex];
	if (!round) return empty;

	// one lane per agent, in the stable agent_ids order (matches the color map)
	const agents = data.agent_ids;
	const laneOf = new Map(agents.map((a, i) => [a, i]));
	const laneSpan = agents.length > 0 ? (innerBottom - innerTop) / agents.length : 0;
	const laneY = (i: number) => innerTop + laneSpan * (i + 0.5);
	const lanes: MessageGraphLane[] = agents.map((agent, index) => ({
		agent,
		index,
		y: laneY(index)
	}));

	// time domain across this round's messages
	const times = round.messages.map((m) => new Date(m.timestamp ?? round.timestamp).getTime());
	const tMin = Math.min(...times);
	const tMax = Math.max(...times);
	const span = tMax - tMin || 1;
	const xOf = (ts: string) =>
		innerLeft + ((new Date(ts).getTime() - tMin) / span) * (innerRight - innerLeft);

	const nodes: MessageGraphNode[] = [];
	const ids = new Set<string>();
	const byId = new Map<string, MessageGraphNode>();

	for (const m of round.messages) {
		if (!m.message_id) continue;
		ids.add(m.message_id);
		const agent = m.agent_id ?? 'unknown';
		const laneIndex = laneOf.get(agent) ?? agents.length; // unknown -> below lanes
		const channel = m.channel ?? 'unknown';
		const ts = m.timestamp ?? round.timestamp;
		const node: MessageGraphNode = {
			id: m.message_id,
			agent,
			laneIndex,
			channel,
			timestamp: ts,
			isPublic: isPublicChannel(channel),
			linked: false,
			contentSentiment: m.content_sentiment ?? null,
			internalSentiment: m.internal_sentiment ?? null,
			x: xOf(ts),
			y: laneOf.has(agent) ? laneY(laneIndex) : innerBottom
		};
		nodes.push(node);
		byId.set(node.id, node);
	}

	// Crisis-day rounds carry responding_to ids with a wrong round segment
	// (temporally impossible); the sequence number is correct, so resolve by
	// rewriting the segment to this round's own prefix. Exact matches win.
	const resolveReply = (rt: string, ownId: string): string | null => {
		if (ids.has(rt)) return rt;
		const seq = rt.match(/_(\d+)$/)?.[1];
		if (!seq) return null;
		const fixed = `${ownId.replace(/_\d+$/, '')}_${seq}`;
		return fixed !== ownId && ids.has(fixed) ? fixed : null;
	};

	const links: MessageGraphLink[] = [];
	for (const m of round.messages) {
		if (!m.message_id || !m.responding_to) continue;
		const sourceId = resolveReply(m.responding_to, m.message_id);
		if (!sourceId) continue;
		const source = byId.get(sourceId);
		const target = byId.get(m.message_id);
		if (!source || !target) continue;
		source.linked = true;
		target.linked = true;
		links.push({
			x1: source.x,
			y1: source.y,
			x2: target.x,
			y2: target.y,
			srcChannel: source.channel,
			tgtChannel: target.channel,
			toPublic: target.isPublic
		});
	}

	// ~5 evenly spaced time ticks
	const ticks: MessageGraphAxisTick[] = [];
	const nTicks = 5;
	for (let i = 0; i < nTicks; i += 1) {
		const t = tMin + (span * i) / (nTicks - 1);
		ticks.push({
			x: innerLeft + ((t - tMin) / span) * (innerRight - innerLeft),
			label: minuteLabel(t)
		});
	}

	return {
		lanes,
		nodes,
		links,
		ticks,
		replyCount: links.length,
		innerLeft,
		innerRight,
		innerTop,
		innerBottom
	};
}
