import { scaleLinear } from 'd3';
import type { VisualizationData } from '$lib/types/types';
import { CHART_HEIGHT, CHART_MARGIN } from '$lib/constants';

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
	/** `points` attribute for an agent's polyli	ne, starting at its first appearance. */
	agentPoints: (agentId: string) => string;
}

export function buildAgentTimeline(data: VisualizationData, width: number): AgentTimeline {
	const m = CHART_MARGIN;
	const innerWidth = width - m.left - m.right;
	const innerHeight = CHART_HEIGHT - m.top - m.bottom;
	const count = data.timeline.length;

	const maxCount = Math.max(
		1,
		...data.timeline.flatMap((round) => Object.values(round.counts))
	);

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
		const firstRoundIndex = data.first_appearance[agentId]?.round_index ?? 0;
		return data.timeline
			.filter((_, index) => index >= firstRoundIndex)
			.map((round, index) => {
				const timelineIndex = index + firstRoundIndex;
				return `${x(timelineIndex)},${y(round.counts[agentId] || 0)}`;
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
