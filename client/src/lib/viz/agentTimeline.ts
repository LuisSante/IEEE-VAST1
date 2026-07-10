import { scaleLinear } from 'd3';
import type { VisualizationData } from '$lib/types/types';
import { CHART_HEIGHT, CHART_MARGIN } from '$lib/constants';

/** A generic per-round count series the timeline chart can render. */
export interface TimelineSeries {
	/** counts[roundIndex][agentId] = message count. */
	counts: Record<string, number>[];
	/** agents to draw, in legend order (already restricted to relevant ones). */
	agentIds: string[];
	/** agentId -> round index where the agent first appears in this series. */
	firstAppearance: Record<string, number>;
}

export interface AgentTimeline {
	/** x pixel position for a timeline round index. */
	x: (index: number) => number;
	/** y pixel position for a message count. */
	y: (count: number) => number;
	yTicks: number[];
	maxCount: number;
	innerWidth: number;
	innerHeight: number;
	baselineY: number;
	margin: typeof CHART_MARGIN;
	/** `points` attribute for an agent's polyline, starting at its first appearance. */
	agentPoints: (agentId: string) => string;
}

/** General series: message counts per agent across all channels. */
export function generalSeries(data: VisualizationData): TimelineSeries {
	return {
		counts: data.timeline.map((round) => round.counts),
		agentIds: data.agent_ids,
		firstAppearance: Object.fromEntries(
			Object.entries(data.first_appearance).map(([agentId, info]) => [agentId, info.round_index])
		)
	};
}

/**
 * Specific series: message counts per agent restricted to a single channel.
 * Counts (and thus the lines) still span the whole timeline, but the agent set
 * is scoped to those active in `roundIndex` for this channel — so the legend
 * matches the message feed 1:1.
 */
export function channelSeries(
	data: VisualizationData,
	channel: string,
	roundIndex: number
): TimelineSeries {
	const counts: Record<string, number>[] = data.rounds.map(() => ({}));
	const firstAppearance: Record<string, number> = {};

	data.rounds.forEach((round, index) => {
		for (const message of round.messages) {
			if (message.channel !== channel || !message.agent_id) continue;
			counts[index][message.agent_id] = (counts[index][message.agent_id] || 0) + 1;
			if (!(message.agent_id in firstAppearance)) firstAppearance[message.agent_id] = index;
		}
	});

	const roundAgents = new Set<string>();
	for (const message of data.rounds[roundIndex]?.messages ?? []) {
		if (message.channel === channel && message.agent_id) roundAgents.add(message.agent_id);
	}

	return {
		counts,
		agentIds: data.agent_ids.filter((agentId) => roundAgents.has(agentId)),
		firstAppearance
	};
}

export function buildTimeline(series: TimelineSeries, width: number): AgentTimeline {
	const m = CHART_MARGIN;
	const innerWidth = width - m.left - m.right;
	const innerHeight = CHART_HEIGHT - m.top - m.bottom;
	const count = series.counts.length;

	const maxCount = Math.max(1, ...series.counts.flatMap((round) => Object.values(round)));

	const x = scaleLinear()
		.domain([0, Math.max(1, count - 1)])
		.range([m.left, m.left + innerWidth]);

	const y = scaleLinear()
		.domain([0, maxCount])
		.range([m.top + innerHeight, m.top]);

	const step = Math.max(1, Math.ceil(maxCount / 4));
	const yTicks: number[] = [];
	for (let tick = 0; tick <= maxCount; tick += step) yTicks.push(tick);

	function agentPoints(agentId: string): string {
		const firstRoundIndex = series.firstAppearance[agentId] ?? 0;
		return series.counts
			.filter((_, index) => index >= firstRoundIndex)
			.map((round, index) => {
				const timelineIndex = index + firstRoundIndex;
				return `${x(timelineIndex)},${y(round[agentId] || 0)}`;
			})
			.join(' ');
	}

	return {
		x,
		y,
		yTicks,
		maxCount,
		innerWidth,
		innerHeight,
		baselineY: m.top + innerHeight,
		margin: m,
		agentPoints
	};
}
