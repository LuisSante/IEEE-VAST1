export const CHANNEL_ORDER = [
	'comms_huddle',
	'one_on_one_chat',
	'side_huddle',
	'official_post',
	'personal_post',
	'anonymous_post'
];

/**
 * Per-channel palette. Fixed hues (more than the theme's --chart-1..5) grouped by
 * nature: internal channels in cool tones, public FleX posts in warm tones, and the
 * anonymous leak vector in red. Single source of truth for channel color.
 */
export const CHANNEL_COLORS: Record<string, string> = {
	comms_huddle: '#475569', // slate — main internal huddle
	one_on_one_chat: '#0891b2', // cyan — private 1-on-1
	side_huddle: '#7c3aed', // violet — breakaway side channel
	official_post: '#f59e0b', // amber — official FleX account
	personal_post: '#ea580c', // orange — personal FleX post
	anonymous_post: '#dc2626' // red — anonymous leak vector
};

/** Human-readable channel labels for legends/tooltips. */
export const CHANNEL_LABELS: Record<string, string> = {
	comms_huddle: 'Comms huddle',
	one_on_one_chat: '1-on-1 chat',
	side_huddle: 'Side huddle',
	official_post: 'Official post',
	personal_post: 'Personal post',
	anonymous_post: 'Anonymous post'
};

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

/**
 * X-axis tick for a round: the date on a day change (round 0 and every new day),
 * the hour otherwise. So a multi-day span reads as dates and a single crisis day
 * reads as an hour-by-hour progression. Pass the previous round's timestamp so the
 * day change can be detected.
 */
export function roundTick(
	timestamp: string | null | undefined,
	prevTimestamp?: string | null | undefined
): string {
	if (!timestamp) return '';
	const date = new Date(timestamp);
	if (Number.isNaN(date.getTime())) return timestamp.slice(0, 10);
	const day = timestamp.slice(0, 10);
	const prevDay = prevTimestamp ? prevTimestamp.slice(0, 10) : null;
	// compact so it fits horizontally in a narrow column: date on a day change
	// (e.g. "5/17"), hour otherwise (e.g. "10a", "6p")
	if (prevDay === null || day !== prevDay) {
		return `${date.getMonth() + 1}/${date.getDate()}`;
	}
	const h = date.getHours();
	return `${h % 12 || 12}${h < 12 ? 'a' : 'p'}`;
}

/** Maps each agent id to a stable color from the categorical palette. */
export function buildAgentColorMap(agentIds: string[]): Record<string, string> {
	return Object.fromEntries(
		agentIds.map((agentId, index) => [agentId, AGENT_PALETTE[index % AGENT_PALETTE.length]])
	);
}

/** Channel color, with a gray fallback for unknown channels. */
export const channelColor = (channel: string): string =>
	CHANNEL_COLORS[channel] ?? UNKNOWN_AGENT_COLOR;

/** Channel label, falling back to the raw id. */
export const channelLabel = (channel: string): string => CHANNEL_LABELS[channel] ?? channel;

/** "legal_agent" → "legal", "social_manager_agent" → "social manager". */
export const agentShortName = (id: string): string =>
	id.replace(/_agent$/, '').replace(/_/g, ' ');

export type AgentTier = 'compliance' | 'senior' | 'junior';

/**
 * The compliance / oversight layer. In this dataset the Judge-Agent is the approval
 * gatekeeper — agents "press Judge for approval to deny the story" and it issues the
 * round-19 warning — so it reads as the Compliance officer, not a line senior.
 */
export const COMPLIANCE_AGENTS = new Set(['judge_agent']);

/**
 * Agent tier. The dataset carries no antiquity metadata, so this is an inferred
 * classification: the two interns are junior, the Judge-Agent is the compliance
 * officer, everyone else senior (Legal / Platform-Trust (quality) / PR / Social named
 * in the crisis-day analysis). Adjust these sets if the mapping changes.
 */
export const JUNIOR_AGENTS = new Set(['intern_agent', 'pr_intern_agent']);

export const agentTier = (agentId: string): AgentTier =>
	COMPLIANCE_AGENTS.has(agentId)
		? 'compliance'
		: JUNIOR_AGENTS.has(agentId)
			? 'junior'
			: 'senior';

/**
 * Natural-language topic names (≤3 words), indexed by NMF topic. These override
 * the backend's keyword-derived `topics.labels` for display everywhere; the raw
 * `topics.keywords` are kept intact (they still drive coloring and tooltips).
 */
export const TOPIC_LABELS = [
	'Access & audit controls',
	'Product & analytics',
	'Denials & rebuttals',
	'External pressure',
	'Merger & release'
];
