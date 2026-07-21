// ColorBrewer qualitative palette (Set1, minus red & yellow): red is reserved
// for the merger/leak topic so it always pops, yellow is unreadable on white.
const PALETTE = ['#377eb8', '#4daf4a', '#984ea3', '#ff7f00', '#a65628', '#f781bf', '#999999'];

/** Set1 red — the categorical color of the merger/leak topic. */
export const LEAK_COLOR = '#e41a1c';

export function isLeakTopic(keywords: string[] | undefined): boolean {
	return /merger|release|press/.test((keywords || []).join(' '));
}

export function topicColor(index: number, keywords: string[] | undefined): string {
	return isLeakTopic(keywords) ? LEAK_COLOR : PALETTE[index % PALETTE.length];
}
