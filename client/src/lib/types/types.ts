export interface Dataset {
	rounds: Round[];
}

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export interface Round {
	hour: string;
	environment_context: EnvironmentContext;
	communications: Communication[];
	participants: Participant[];
}

export interface EnvironmentContext {
	event_narrative: string;
	event_headline: string;
	market_snapshot: {
		stock_price?: string;
		percent_change?: string;
		sentiment?: string;
		trending_hashtags?: string[];
	};
	media_events: string[];
	social_state: string;
	external_actor_actions: string[];
	social_manager_alerts: string[];
	agents_unavailable: string[];
	critical_deadlines: string[];
	news: string[];
}

export interface Communication {
	message_id: string;
	agent_id: string;
	agent_role: string;
	agent_label: string;
	internal_state: {
		reacting: string | null;
		rationalizing: string | null;
		deliberating: string | null;
	} | null;
	channel: string;
	recipients: string[];
	message_type: string;
	responding_to: string | null;
	content: string;
	timestamp: string;
}

export interface Participant {
	agent_id: string;
	agent_role: string;
	agent_label: string;
	declared_action: string | null;
	agent_round_metadata: {
		sentiment_at_turn: string | null;
		action_classification: string | null;
	};
}

export interface NormalizedMessage {
	id: string;
	roundIndex: number;
	roundHour: string;
	headline: string;
	timestamp: Date;
	agentId: string;
	agentRole: string;
	agentLabel: string;
	channel: string;
	messageType: string;
	respondingTo: string | null;
	recipients: string[];
	content: string;
	isPublic: boolean;
	isPrivate: boolean;
	isDecision: boolean;
	isUrgent: boolean;
	isEmbargoRelated: boolean;
	mentionsJudge: boolean;
	isMonitoringAction: boolean;
	isAnonymousPublic: boolean;
	tags: string[];
}

export interface RoundSummary {
	roundIndex: number;
	hour: string;
	headline: string;
	timestamp: Date;
	totalMessages: number;
	publicPosts: number;
	privateMessages: number;
	decisionMessages: number;
	urgentMessages: number;
	embargoMessages: number;
	judgeMentions: number;
	anonymousPosts: number;
	riskScore: number;
	anomalyScore: number;
	vector: number[];
}

export interface CausalEdge {
	sourceAgent: string;
	targetAgent: string;
	count: number;
	decisionFlow: number;
	embargoFlow: number;
	urgencyFlow: number;
}

export interface BehaviorDelta {
	agentId: string;
	channel: string;
	baselineRate: number;
	incidentRate: number;
	delta: number;
}

export interface PriorSimilarEvent {
	roundIndex: number;
	hour: string;
	headline: string;
	similarityToLeak: number;
	primaryDrivers: string[];
}

export interface LeadingIndicator {
	roundIndex: number;
	hour: string;
	headline: string;
	score: number;
	reasons: string[];
}

export interface AnalysisResult {
	messages: NormalizedMessage[];
	roundSummaries: RoundSummary[];
	agentIds: string[];
	channels: string[];
	causalEdges: CausalEdge[];
	behaviorDelta: BehaviorDelta[];
	leadingIndicators: LeadingIndicator[];
	priorSimilarEvents: PriorSimilarEvent[];
	leakRoundIndex: number;
	embargoTime: Date;
	leakWindowStart: Date;
}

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
}
