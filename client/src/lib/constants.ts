export const CHANNEL_ORDER = [
	'comms_huddle',
	'one_on_one_chat',
	'side_huddle',
	'official_post',
	'personal_post',
	'anonymous_post'
];

/**
 * Categorical palette for agent series. Kept as fixed hues because we need more
 * distinct colors than the theme's --chart-1..5 provide. Single source of truth.
 */
export const AGENT_PALETTE = [
	'#2563eb',
	'#dc2626',
	'#16a34a',
	'#9333ea',
	'#ea580c',
	'#0891b2',
	'#4f46e5',
	'#be123c'
];

/** Fallback color for messages/participants whose agent has no palette entry. */
export const UNKNOWN_AGENT_COLOR = '#6b7280';

/** Dot color for public (FleX) vs internal channels in the sidebar. */
export const CHANNEL_DOT = { public: '#ea580c', internal: '#94a3b8' } as const;

export const CHART_MARGIN = { top: 18, right: 24, bottom: 46, left: 42 };
export const CHART_HEIGHT = 215;
export const FALLBACK_CHART_WIDTH = 960;

/** Rounds flagged as the embargo/leak window — highlighted across the UI. */
export const HIGHLIGHTED_TIMESTAMPS = new Set(['2046-06-05T17:00:00', '2046-06-05T18:00:00']);

export const isPublicChannel = (channel: string): boolean => channel.includes('post');

export function isHighlightedTimestamp(timestamp: string | null | undefined): boolean {
	return Boolean(timestamp && HIGHLIGHTED_TIMESTAMPS.has(timestamp));
}

/** Maps each agent id to a stable color from the categorical palette. */
export function buildAgentColorMap(agentIds: string[]): Record<string, string> {
	return Object.fromEntries(
		agentIds.map((agentId, index) => [agentId, AGENT_PALETTE[index % AGENT_PALETTE.length]])
	);
}
