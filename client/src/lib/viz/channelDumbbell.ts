import { scaleLinear } from 'd3';

import type { ChannelUsage } from '$lib/types/types';

export interface DumbbellRow extends ChannelUsage {
	/** the channel first appears on the crisis day — the evasion signature. */
	isNew: boolean;
	y: number;
}

export interface Dumbbell {
	rows: DumbbellRow[];
	x: (count: number) => number;
	xTicks: number[];
	rowHeight: number;
	innerWidth: number;
	height: number;
	margin: { top: number; right: number; bottom: number; left: number };
}

export const DUMBBELL_MARGIN = { top: 24, right: 64, bottom: 8, left: 168 };
const ROW_HEIGHT = 34;

/** Public-channel usage rows (baseline → crisis), sorted by biggest shift. */
export function buildDumbbell(
	channels: ChannelUsage[],
	crisisStart: number,
	width: number
): Dumbbell {
	const m = DUMBBELL_MARGIN;
	const innerWidth = Math.max(0, width - m.left - m.right);

	const rows = channels
		.filter((c) => c.is_public && c.baseline + c.crisis > 0)
		.sort((a, b) => b.crisis - b.baseline - (a.crisis - a.baseline))
		.map((c, i) => ({
			...c,
			isNew: c.first_round >= crisisStart,
			y: m.top + i * ROW_HEIGHT + ROW_HEIGHT / 2
		}));

	const maxCount = Math.max(1, ...rows.map((r) => Math.max(r.baseline, r.crisis)));
	const x = scaleLinear().domain([0, maxCount]).range([0, innerWidth]);

	const step = maxCount > 8 ? 4 : 2;
	const xTicks = Array.from({ length: Math.floor(maxCount / step) + 1 }, (_, i) => i * step);

	return {
		rows,
		x: (v) => x(v),
		xTicks,
		rowHeight: ROW_HEIGHT,
		innerWidth,
		height: m.top + rows.length * ROW_HEIGHT + m.bottom,
		margin: m
	};
}
