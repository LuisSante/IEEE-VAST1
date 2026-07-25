export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export interface VisualizationFirstAppearance {
	round_index: number;
	round_timestamp: string;
	message_timestamp: string;
}

export interface VisualizationTimelineRound {
	index: number;
	timestamp: string;
	counts: Record<string, number>;
}

export interface VisualizationMessage {
	message_id: string | null;
	responding_to: string | null;
	agent_id: string | null;
	timestamp: string | null;
	channel: string | null;
	recipients: string[];
	message: string;
	internal_state: Record<string, string | null> | null;
	/** VADER sentence-averaged compound of the public content, [-1,1] or null */
	content_sentiment: number | null;
	/** VADER sentence-averaged compound of the internal_state, [-1,1] or null */
	internal_sentiment: number | null;
	/** mean crisis_share over the message's tokens, ∈ [0,1] (null if ≤5 tokens) */
	crisis_share: number | null;
	/** semantic distance internal_state ↔ content (1 − cos), ∈ [0,1]; null when either side is missing */
	dissonance: number | null;
}

export interface VisualizationParticipant {
	agent_id: string | null;
	agent_role: string | null;
	agent_label: string | null;
	declared_action: string | null;
	sentiment_at_turn: string | null;
	action_classification: string | null;
}

export interface VisualizationRound {
	index: number;
	timestamp: string;
	headline: string;
	environment_context: Record<string, JsonValue>;
	participants: VisualizationParticipant[];
	messages: VisualizationMessage[];
}

export interface TopicWord {
	word: string;
	weight: number;
}

export interface VisualizationTopics {
	labels: string[];
	keywords: string[][];
	/** topic_words[topicIndex] — top weighted words (with H weight) per topic. */
	topic_words: TopicWord[][];
	/** weights[roundIndex][topicIndex] — normalized topic proportion per round. */
	weights: number[][];
	k: number;
	/** agent ids, aligned with `influence` rows. */
	agents: string[];
	/** influence[agentIndex][topicIndex] — summed topic weight over that agent's messages. */
	influence: number[][];
	/** per-channel per-round topic weights (same 7 topics, restricted to the channel). */
	weights_by_channel?: Record<string, number[][]>;
	/** per-channel agent × topic influence. */
	influence_by_channel?: Record<string, number[][]>;
	/** per-round agent × topic influence (roundIndex → agent → topic). */
	influence_by_round?: number[][][];
	/** message_id → dominant topic index (for the message-level DAG). */
	message_topic?: Record<string, number>;
}

export interface CausalEvent {
	id: string;
	round_index: number;
	timestamp: string;
	actor: string;
	kind: 'signal' | 'decision' | 'enforcement' | 'leak';
	title: string;
	detail: string;
	channel: string;
	topic: number;
	message_id: string;
	responding_to: string | null;
	embargo_critical: boolean;
}

export interface VisualizationDissonance {
	agents: string[];
	/** matrix[agentIndex][roundIndex] — mean dissonance (0..1); -1 = no message with both fields. */
	matrix: number[][];
	counts: number[][];
	/** 'embeddings' (semantic) or 'tfidf' (fallback). */
	method: string;
}

/** Linked-view selection: an agent, optionally pinned to a round. */
export interface AgentRoundSelection {
	agent: string;
	/** null = agent-only filter (e.g. picked from a legend chip). */
	round: number | null;
}

/** Round indices splitting the timeline for the question2 view. */
export interface Question2Markers {
	/** first round of the crisis day (hourly rounds). */
	crisis_start: number;
	/** round where the merger goes public (one hour before the embargo lift). */
	release_round: number;
}

/** One message with both internal_state and content: think vs write. */
export interface DissonancePair {
	message_id: string;
	round: number;
	hour: string;
	agent: string;
	channel: string;
	/** 1 − cosine(internal, content) in embedding space (0..1). */
	dissonance: number;
	internal: string;
	content: string;
}

/** Agent × channel message counts: embargo baseline vs crisis day. */
export interface ChannelUsage {
	agent: string;
	channel: string;
	baseline: number;
	crisis: number;
	first_round: number;
	is_public: boolean;
}

export interface Question2Data {
	hours: string[];
	markers: Question2Markers;
	dissonance: VisualizationDissonance;
	pairs: DissonancePair[];
	channels: ChannelUsage[];
}

export interface VisualizationLexiconRound {
	index: number;
	timestamp: string;
	share: number;
}

/** edge selection in the communication graph — persisted across tab switches */
export type GraphSelection =
	| { kind: 'pair'; source: string; target: string }
	| { kind: 'ac'; agent: string; channel: string }
	| null;

export interface VisualizationEvent {
	event_id: string;
	round: number;
	channel: string;
	start: string;
	end: string;
	description: string;
	outcome: string;
	actors: string[];
	messages: string[];
	/** mean crisis affinity over the event's pooled tokens ∈ [0, 1]. */
	crisis_share: number;
	/** top words by total crisis contribution — what drove the score. */
	top_words: string[];
}

export interface VisualizationData {
	timestamps: string[];
	agent_ids: string[];
	first_appearance: Record<string, VisualizationFirstAppearance>;
	timeline: VisualizationTimelineRound[];
	rounds: VisualizationRound[];
	topics?: VisualizationTopics;
	causal_events?: CausalEvent[];
	dissonance?: VisualizationDissonance;
	lexicon?: VisualizationLexiconRound[];
	events?: VisualizationEvent[];
}
