import { line, scaleLinear } from 'd3';

export interface TrajectoryPoint {
	round: number;
	value: number;
}

export interface TrajectoryLine {
	agent: string;
	path: string;
	points: TrajectoryPoint[];
}

export interface Trajectory {
	lines: TrajectoryLine[];
	x: (roundIndex: number) => number;
	y: (value: number) => number;
	yTicks: number[];
	innerWidth: number;
	innerHeight: number;
	margin: { top: number; right: number; bottom: number; left: number };
}

export const TRAJECTORY_MARGIN = { top: 22, right: 56, bottom: 38, left: 36 };

/**
 * Per-agent dissonance lines over rounds. `matrix[agentIndex][roundIndex]`
 * uses -1 for "no pair in that round" → the line breaks there (d3 defined()).
 */
export function buildTrajectory(
	agents: string[],
	matrix: number[][],
	nRounds: number,
	width: number,
	height: number
): Trajectory {
	const m = TRAJECTORY_MARGIN;
	const innerWidth = Math.max(0, width - m.left - m.right);
	const innerHeight = Math.max(0, height - m.top - m.bottom);

	const x = scaleLinear()
		.domain([0, Math.max(1, nRounds - 1)])
		.range([0, innerWidth]);
	const y = scaleLinear().domain([0, 1]).range([innerHeight, 0]);

	const lineGen = line<number>()
		.defined((v) => v >= 0)
		.x((_v, i) => x(i))
		.y((v) => y(v));

	const lines: TrajectoryLine[] = agents.map((agent, ai) => ({
		agent,
		path: lineGen(matrix[ai]) || '',
		points: matrix[ai]
			.map((value, round) => ({ round, value }))
			.filter((p) => p.value >= 0)
	}));

	return {
		lines,
		x: (i) => x(i),
		y: (v) => y(v),
		yTicks: [0, 0.25, 0.5, 0.75, 1],
		innerWidth,
		innerHeight,
		margin: m
	};
}
