const PALETTE = ['#3b82f6', '#14b8a6', '#f59e0b', '#a3a3a3', '#8b5cf6', '#ec4899', '#64748b'];

export function isLeakTopic(keywords: string[] | undefined): boolean {
	return /merger|release|press/.test((keywords || []).join(' '));
}

export function topicColor(index: number, keywords: string[] | undefined): string {
	return isLeakTopic(keywords) ? '#dc2626' : PALETTE[index % PALETTE.length];
}
