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
	/** width of one round column (same as a heatmap cell). */
	colWidth: number;
	innerWidth: number;
	innerHeight: number;
	margin: { top: number; right: number; bottom: number; left: number };
}

/**
 * Mirrors the DissonanceHeatmap grid so both charts share the x axis:
 * 64px label gutter + 1px gap + N equal columns separated by 1px gaps.
 */
export const TRAJECTORY_MARGIN = { top: 22, right: 0, bottom: 38, left: 65 };
const COL_GAP = 1;

/**
 * Per-agent dissonance lines over rounds. `matrix[agentIndex][roundIndex]`
 * uses -1 for "no pair in that round" → the line breaks there (d3 defined()).
 * Each round is plotted at the center of its heatmap column.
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

	const n = Math.max(1, nRounds);
	const colWidth = Math.max(0, (innerWidth - (n - 1) * COL_GAP) / n);
	const x = (i: number): number => i * (colWidth + COL_GAP) + colWidth / 2;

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
		x,
		y: (v) => y(v),
		yTicks: [0, 0.25, 0.5, 0.75, 1],
		colWidth,
		innerWidth,
		innerHeight,
		margin: m
	};
}
