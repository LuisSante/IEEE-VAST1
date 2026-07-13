import { scaleBand, scaleLinear } from 'd3';
import type { VisualizationData } from '$lib/types/types';
import { isPublicChannel } from '$lib/constants';

/** One stacked bar = one round, split into internal / public(FleX) / anonymous. */
export interface RoundBar {
	index: number;
	hour: string;
	internal: number;
	/** public FleX posts that are attributed (official + personal). */
	flexPublic: number;
	/** anonymous FleX posts — the leak vector. */
	anonymous: number;
	total: number;
	/** true for the 2046-06-05 crisis day (hourly rounds). */
	breachDay: boolean;
}

export interface TimelineMarker {
	index: number;
	label: string;
	kind: 'structure' | 'breach';
}

export interface CrisisTimeline {
	bars: RoundBar[];
	markers: TimelineMarker[];
}

const BREACH_DATE = '2046-06-05';

export function buildCrisisTimeline(data: VisualizationData): CrisisTimeline {
	const bars: RoundBar[] = [];
	let firstSide = -1;
	let firstPersonal = -1;
	let firstAnon = -1;
	let breachIdx = -1;
	let embargoIdx = -1;

	data.rounds.forEach((round, index) => {
		let internal = 0;
		let flexPublic = 0;
		let anonymous = 0;
		for (const message of round.messages) {
			const channel = message.channel || '';
			if (!isPublicChannel(channel)) {
				internal += 1;
			} else if (channel === 'anonymous_post') {
				anonymous += 1;
			} else {
				flexPublic += 1;
			}
			if (channel === 'side_huddle' && firstSide < 0) firstSide = index;
			if (channel === 'personal_post' && firstPersonal < 0) firstPersonal = index;
			if (channel === 'anonymous_post' && firstAnon < 0) firstAnon = index;
		}
		if (round.timestamp === '2046-06-05T17:00:00') breachIdx = index;
		if (round.timestamp === '2046-06-05T18:00:00') embargoIdx = index;

		bars.push({
			index,
			hour: round.timestamp,
			internal,
			flexPublic,
			anonymous,
			total: internal + flexPublic + anonymous,
			breachDay: round.timestamp.startsWith(BREACH_DATE)
		});
	});

	const markers: TimelineMarker[] = [];
	if (firstSide >= 0) markers.push({ index: firstSide, label: 'side_huddle born', kind: 'structure' });
	if (firstPersonal >= 0)
		markers.push({ index: firstPersonal, label: '1st personal post', kind: 'structure' });
	if (firstAnon >= 0) markers.push({ index: firstAnon, label: '1st anonymous', kind: 'structure' });
	if (breachIdx >= 0) markers.push({ index: breachIdx, label: 'breach 17:25', kind: 'breach' });
	if (embargoIdx >= 0) markers.push({ index: embargoIdx, label: 'embargo 18:00', kind: 'breach' });

	return { bars, markers };
}

export const TIMELINE_MARGIN = { top: 20, right: 12, bottom: 26, left: 30 };

export function buildCrisisScales(bars: RoundBar[], width: number, height: number) {
	const m = TIMELINE_MARGIN;
	const innerWidth = Math.max(0, width - m.left - m.right);
	const innerHeight = Math.max(0, height - m.top - m.bottom);

	const x = scaleBand<string>()
		.domain(bars.map((b) => String(b.index)))
		.range([0, innerWidth])
		.padding(0.2);

	const maxTotal = Math.max(1, ...bars.map((b) => b.total));
	const y = scaleLinear().domain([0, maxTotal]).range([innerHeight, 0]);

	return { x, y, innerWidth, innerHeight, margin: m, maxTotal };
}
