import { scaleBand, type ScaleBand } from 'd3';

import type { VisualizationData } from '$lib/types/types';
import { CHANNEL_ORDER, agentSeniority, type Seniority } from '$lib/constants';

/**
 * Channel-usage swimlanes: one lane per agent, rounds on the X axis, one dot per
 * (agent, round, channel) colored by channel and sized by message count. The first
 * time an agent touches a channel is flagged `isDebut` — the "channel born" moment
 * that carries this dataset's story (e.g. legal_agent's first #anonymous_post).
 */
export interface ChannelDot {
	agent: string;
	roundIndex: number;
	channel: string;
	count: number;
	/** true only on the round where this agent first used this channel. */
	isDebut: boolean;
}

export interface SwimlaneRound {
	index: number;
	timestamp: string;
	/** the 2046-06-05 crisis day (hourly rounds). */
	breachDay: boolean;
}

/** A seniority group of agent rows, rendered as a labelled band in the swimlane. */
export interface SwimlaneBand {
	key: Seniority;
	/** short uppercase gutter label, e.g. 'SENIORS'. */
	label: string;
	/** agent ids in this band, in their original order. */
	agents: string[];
}

export interface ChannelSwimlanesData {
	agents: string[];
	/** agent rows grouped by seniority, seniors first (drives the band dividers). */
	bands: SwimlaneBand[];
	dots: ChannelDot[];
	rounds: SwimlaneRound[];
	maxCount: number;
	/** number of distinct (agent, channel) pairs that debuted on the crisis day. */
	debutCount: number;
}

const BREACH_DATE = '2046-06-05';

export function buildChannelSwimlanes(data: VisualizationData): ChannelSwimlanesData {
	// order rows by seniority so P2's "change of ownership" reads as a vertical band:
	// seniors on top, junior interns below. Original order is kept within each band.
	const seniors = data.agent_ids.filter((id) => agentSeniority(id) === 'senior');
	const juniors = data.agent_ids.filter((id) => agentSeniority(id) === 'junior');
	const agents = [...seniors, ...juniors];
	const bands: SwimlaneBand[] = [];
	if (seniors.length) bands.push({ key: 'senior', label: 'SENIORS', agents: seniors });
	if (juniors.length) bands.push({ key: 'junior', label: 'JUNIORS', agents: juniors });
	const rounds: SwimlaneRound[] = data.rounds.map((r) => ({
		index: r.index,
		timestamp: r.timestamp,
		breachDay: (r.timestamp || '').startsWith(BREACH_DATE)
	}));

	// first round each (agent, channel) pair appears — its debut round.
	const debutRound = new Map<string, number>();
	for (const round of data.rounds) {
		for (const message of round.messages) {
			const key = `${message.agent_id ?? 'unknown'}|${message.channel ?? 'unknown'}`;
			if (!debutRound.has(key)) debutRound.set(key, round.index);
		}
	}

	// message counts per (agent, round, channel).
	const cells = new Map<string, ChannelDot>();
	for (const round of data.rounds) {
		for (const message of round.messages) {
			const agent = message.agent_id ?? 'unknown';
			const channel = message.channel ?? 'unknown';
			const key = `${agent}|${round.index}|${channel}`;
			const existing = cells.get(key);
			if (existing) {
				existing.count += 1;
			} else {
				cells.set(key, {
					agent,
					roundIndex: round.index,
					channel,
					count: 1,
					isDebut: debutRound.get(`${agent}|${channel}`) === round.index
				});
			}
		}
	}

	const dots = [...cells.values()];
	const maxCount = Math.max(1, ...dots.map((d) => d.count));

	const crisisStart = rounds.find((r) => r.breachDay)?.index ?? Number.POSITIVE_INFINITY;
	const debutCount = new Set(
		dots
			.filter((d) => d.isDebut && d.roundIndex >= crisisStart)
			.map((d) => `${d.agent}|${d.channel}`)
	).size;

	return { agents, bands, dots, rounds, maxCount, debutCount };
}

export const SWIMLANE_MARGIN = { top: 38, right: 16, bottom: 50, left: 104 };

export interface SwimlaneScales {
	x: ScaleBand<number>;
	y: ScaleBand<string>;
	innerWidth: number;
	innerHeight: number;
	margin: typeof SWIMLANE_MARGIN;
}

export function buildSwimlaneScales(
	agents: string[],
	rounds: SwimlaneRound[],
	width: number,
	height: number
): SwimlaneScales {
	const m = SWIMLANE_MARGIN;
	const innerWidth = Math.max(0, width - m.left - m.right);
	const innerHeight = Math.max(0, height - m.top - m.bottom);

	const x = scaleBand<number>()
		.domain(rounds.map((r) => r.index))
		.range([0, innerWidth])
		.padding(0.12);

	const y = scaleBand<string>().domain(agents).range([0, innerHeight]).padding(0.3);

	return { x, y, innerWidth, innerHeight, margin: m };
}

export interface PositionedDot extends ChannelDot {
	cx: number;
	cy: number;
	r: number;
}

/**
 * Places each dot inside its (agent, round) cell. When an agent used several channels
 * in one round, spread them horizontally across the cell so none overlap; radius grows
 * with message count (sqrt so area ≈ count).
 */
export function layoutSwimlaneDots(
	dots: ChannelDot[],
	scales: SwimlaneScales,
	maxCount: number
): PositionedDot[] {
	const bw = scales.x.bandwidth();
	const laneCenter = scales.y.bandwidth() / 2;
	const rMax = Math.min(6, Math.max(3, scales.y.bandwidth() / 2 - 1));

	const groups = new Map<string, ChannelDot[]>();
	for (const dot of dots) {
		const key = `${dot.agent}|${dot.roundIndex}`;
		const group = groups.get(key);
		if (group) group.push(dot);
		else groups.set(key, [dot]);
	}

	const positioned: PositionedDot[] = [];
	for (const group of groups.values()) {
		group.sort((a, b) => CHANNEL_ORDER.indexOf(a.channel) - CHANNEL_ORDER.indexOf(b.channel));
		const k = group.length;
		group.forEach((dot, j) => {
			const cellX = scales.x(dot.roundIndex) ?? 0;
			const laneY = scales.y(dot.agent) ?? 0;
			positioned.push({
				...dot,
				cx: cellX + (bw * (j + 1)) / (k + 1),
				cy: laneY + laneCenter,
				r: 2 + (rMax - 2) * Math.sqrt(dot.count / maxCount)
			});
		});
	}
	return positioned;
}
