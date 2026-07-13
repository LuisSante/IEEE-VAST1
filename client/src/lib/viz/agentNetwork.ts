import type { VisualizationRound } from '$lib/types/types';

/** recipient role names in the data map to these agent_ids. */
const ROLE_TO_AGENT: Record<string, string> = {
	pr: 'pr_agent',
	platform_trust: 'quality_agent',
	social_manager: 'social_media_agent',
	legal: 'legal_agent',
	pr_intern: 'pr_intern_agent',
	intern: 'intern_agent',
	judge: 'judge_agent'
};

export interface NetworkNode {
	id: string;
	messages: number;
	// mutated by the force simulation
	x?: number;
	y?: number;
	fx?: number | null;
	fy?: number | null;
}

export interface NetworkLink {
	source: string | NetworkNode;
	target: string | NetworkNode;
	count: number;
}

export interface AgentNetwork {
	nodes: NetworkNode[];
	links: NetworkLink[];
}

/**
 * Directed "who engages with whom" graph for a single round.
 * An edge sender→target is created from explicit recipients (roles, not ALL)
 * and from `responding_to` (the author of the parent message).
 */
export function buildAgentNetwork(
	round: VisualizationRound,
	channel: string | null = null
): AgentNetwork {
	const messages = channel
		? round.messages.filter((m) => m.channel === channel)
		: round.messages;
	const byId = new Map(messages.map((m) => [m.message_id, m]));
	const present = new Set<string>();
	const messageCount: Record<string, number> = {};
	const linkMap = new Map<string, NetworkLink>();

	for (const message of messages) {
		const sender = message.agent_id;
		if (!sender) continue;
		present.add(sender);
		messageCount[sender] = (messageCount[sender] || 0) + 1;

		const targets = new Set<string>();
		for (const recipient of message.recipients || []) {
			if (recipient === 'ALL') continue;
			const agent = ROLE_TO_AGENT[recipient];
			if (agent) targets.add(agent);
		}
		if (message.responding_to && byId.has(message.responding_to)) {
			const parent = byId.get(message.responding_to);
			if (parent?.agent_id) targets.add(parent.agent_id);
		}

		for (const target of targets) {
			if (target === sender) continue;
			const key = `${sender}->${target}`;
			const existing = linkMap.get(key);
			if (existing) existing.count += 1;
			else linkMap.set(key, { source: sender, target, count: 1 });
		}
	}

	const nodes: NetworkNode[] = [...present].map((id) => ({ id, messages: messageCount[id] || 0 }));
	// include edge endpoints that never spoke this round (e.g. addressed but silent)
	for (const link of linkMap.values()) {
		const targetId = typeof link.target === 'string' ? link.target : link.target.id;
		if (!present.has(targetId)) {
			present.add(targetId);
			nodes.push({ id: targetId, messages: 0 });
		}
	}

	return { nodes, links: [...linkMap.values()] };
}

export function nodeRadius(messages: number): number {
	return Math.max(9, Math.min(26, 9 + Math.sqrt(messages) * 2.4));
}
