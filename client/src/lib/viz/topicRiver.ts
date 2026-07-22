import { area, curveBasis, scaleLinear, stack, stackOffsetSilhouette, max, min } from 'd3';

export interface TopicArea {
	topicIndex: number;
	path: string;
}

export interface TopicRiver {
	areas: TopicArea[];
	x: (roundIndex: number) => number;
	innerWidth: number;
	innerHeight: number;
	margin: { top: number; right: number; bottom: number; left: number };
}

export const TOPIC_MARGIN = { top: 14, right: 14, bottom: 50, left: 14 };

/** Build a themeriver (silhouette-stacked area) from per-round topic weights. */
export function buildTopicRiver(weights: number[][], k: number, width: number, height: number): TopicRiver {
	const m = TOPIC_MARGIN;
	const innerWidth = Math.max(0, width - m.left - m.right);
	const innerHeight = Math.max(0, height - m.top - m.bottom);

	const keys = Array.from({ length: k }, (_, i) => i);
	const rows = weights.map((w, i) => {
		const row: Record<string, number> = { i };
		for (let ki = 0; ki < k; ki++) row[ki] = w[ki] || 0;
		return row;
	});

	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	const series = stack<any>().keys(keys as unknown as string[]).offset(stackOffsetSilhouette)(rows);

	const x = scaleLinear()
		.domain([0, Math.max(1, weights.length - 1)])
		.range([0, innerWidth]);
	const lo = min(series, (s) => min(s, (d) => d[0])) ?? 0;
	const hi = max(series, (s) => max(s, (d) => d[1])) ?? 1;
	const y = scaleLinear().domain([lo, hi]).range([innerHeight, 0]);

	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	const areaGen = area<any>()
		.x((_d, i) => x(i))
		.y0((d) => y(d[0]))
		.y1((d) => y(d[1]))
		.curve(curveBasis);

	const areas: TopicArea[] = series.map((s, ki) => ({
		topicIndex: ki,
		path: areaGen(s) || ''
	}));

	return { areas, x, innerWidth, innerHeight, margin: m };
}
