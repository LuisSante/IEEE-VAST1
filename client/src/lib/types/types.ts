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

export interface VisualizationData {
	timestamps: string[];
	agent_ids: string[];
	first_appearance: Record<string, VisualizationFirstAppearance>;
	timeline: VisualizationTimelineRound[];
	rounds: VisualizationRound[];
}
