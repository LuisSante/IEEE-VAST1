import type { VisualizationData } from '$lib/types/types';

/** Channel lanes, ordered bottom→top by exposure (private at the bottom, public/leak on top). */
export const DAG_CHANNELS = [
	'side_huddle',
	'one_on_one_chat',
	'comms_huddle',
	'official_post',
	'personal_post',
	'anonymous_post'
];

export interface DagNode {
	id: string;
	roundIndex: number;
	/** position within its round (0..1), by message order. */
	frac: number;
	channel: string;
	agent: string;
	topic: number | null;
	content: string;
}

export interface DagEdge {
	source: string;
	target: string;
	/** true when the reply crosses to a different channel (private↔public bridge). */
	crossChannel: boolean;
}

export interface MessageDag {
	nodes: DagNode[];
	edges: DagEdge[];
	channels: string[];
}

/** Build the real reply graph (responding_to) as time × channel nodes + edges. */
export function buildMessageDag(data: VisualizationData): MessageDag {
	const messageTopic = data.topics?.message_topic ?? {};
	const nodes: DagNode[] = [];
	const byId = new Map<string, DagNode>();

	data.rounds.forEach((round, roundIndex) => {
		const msgs = round.messages;
		msgs.forEach((m, i) => {
			if (!m.message_id) return;
			const node: DagNode = {
				id: m.message_id,
				roundIndex,
				frac: msgs.length > 1 ? i / (msgs.length - 1) : 0.5,
				channel: m.channel || 'unknown',
				agent: m.agent_id || 'unknown',
				topic: m.message_id in messageTopic ? messageTopic[m.message_id] : null,
				content: m.message || ''
			};
			nodes.push(node);
			byId.set(node.id, node);
		});
	});

	const edges: DagEdge[] = [];
	data.rounds.forEach((round) => {
		for (const m of round.messages) {
			if (!m.responding_to || !m.message_id) continue;
			const parent = byId.get(m.responding_to);
			const child = byId.get(m.message_id);
			if (!parent || !child) continue;
			edges.push({
				source: parent.id,
				target: child.id,
				crossChannel: parent.channel !== child.channel
			});
		}
	});

	return { nodes, edges, channels: DAG_CHANNELS };
}
