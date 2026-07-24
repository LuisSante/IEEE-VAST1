<script lang="ts">
	import type {
		GraphSelection,
		VisualizationData,
		VisualizationEvent,
		VisualizationMessage
	} from '$lib/types/types';
	import {
		CHANNEL_ORDER,
		buildAgentColorMap,
		isPublicChannel,
		channelLabel as channelLabelFor,
		agentShortName
	} from '$lib/constants';
	import { topicColor } from '$lib/topicColors';
	import TopicRiver from '$lib/components/charts/TopicRiver.svelte';
	import LexiconBars from '$lib/components/charts/LexiconBars.svelte';
	import AgentTopicHeatmap from '$lib/components/charts/AgentTopicHeatmap.svelte';
	import AgentThemeHeatmap from '$lib/components/charts/AgentThemeHeatmap.svelte';
	import ChannelThemeHeatmap from '$lib/components/charts/ChannelThemeHeatmap.svelte';
	import WordCloud from '$lib/components/charts/WordCloud.svelte';
	import ChannelSwimlanes from '$lib/components/charts/ChannelSwimlanes.svelte';
	import TopicWordsPanel from '$lib/components/TopicWordsPanel.svelte';
	import EvidencePanel from '$lib/components/EvidencePanel.svelte';
	import EventTimeline from '$lib/components/charts/EventTimeline.svelte';
	import AgentGraph from '$lib/components/charts/AgentGraph.svelte';
	import ChannelMenu from '$lib/components/controls/ChannelMenu.svelte';

	let { data }: { data: VisualizationData } = $props();

	// Shared selection — the timeline (panel 5) is the master selector,
	// the control panel (panel 1) filters by channel across panels 2·3·4.
	let selectedRoundIndex = $state(0);
	let selectedChannel = $state<string | null>(null);
	let selectedMessageId = $state<string | null>(null);
	// a dot in the channels overview pins agent + round + channel — the word cloud
	// and the messages panel filter down to that agent's messages (toggle to clear)
	let selectedAgent = $state<string | null>(null);
	function pickDot(agent: string, round: number, channel: string): void {
		const same =
			selectedAgent === agent && selectedRoundIndex === round && selectedChannel === channel;
		if (same) {
			selectedAgent = null;
			selectedChannel = null;
			return;
		}
		selectedAgent = agent;
		selectedRoundIndex = round;
		selectedChannel = channel;
	}
	// a topic keyword clicked in panel 1 → painted in the messages panel
	let selectedKeyword = $state<string | null>(null);
	let selectedKeywordColor = $state('#000');
	function pickKeyword(word: string, topic: number): void {
		if (word === selectedKeyword) {
			selectedKeyword = null;
			return;
		}
		selectedKeyword = word;
		selectedKeywordColor = topicColor(topic, data.topics?.keywords?.[topic]);
	}
	let overviewMode = $state<'river' | 'lexicon' | 'channels'>('river');
	// the agent pin is a channels-overview concept — drop it when leaving that mode
	// so river/lexicon don't silently filter the word cloud by an unseen selection
	$effect(() => {
		if (overviewMode !== 'channels') selectedAgent = null;
	});
	let view = $state<'dashboard' | 'behavior' | 'graph'>('dashboard');
	// graph-tab edge selection — lives here so it survives tab switches
	let graphSelection = $state<GraphSelection>(null);
	let heatmapMode = $state<'aggregate' | 'round' | 'theme'>('aggregate');
	// global topic legend: hovering a topic highlights it across every panel
	let hoveredTopic = $state<number | null>(null);

	// event timeline (now in the dashboard): word-cloud words highlight events,
	// and clicking an event shows its messages in the messages panel
	let highlightWords = $state<string[]>([]);
	let selectedEvent = $state<VisualizationEvent | null>(null);
	function toggleHighlightWord(word: string): void {
		highlightWords = highlightWords.includes(word)
			? highlightWords.filter((w) => w !== word)
			: [...highlightWords, word];
	}

	const roundCount = $derived(data.rounds.length);
	const agentCount = $derived(data.agent_ids.length);
	const selectedRound = $derived(data.rounds[selectedRoundIndex]);
	const colorByAgent = $derived(buildAgentColorMap(data.agent_ids));

	// resolve a selected event's message ids to full messages for the messages panel
	const messageById = $derived.by<Map<string, VisualizationMessage>>(() => {
		const m = new Map<string, VisualizationMessage>();
		for (const r of data.rounds)
			for (const msg of r.messages) if (msg.message_id) m.set(msg.message_id, msg);
		return m;
	});
	const eventMessages = $derived<VisualizationMessage[] | null>(
		selectedEvent
			? selectedEvent.messages
					.map((id) => messageById.get(id))
					.filter((m): m is VisualizationMessage => Boolean(m))
			: null
	);

	const channelCatalog = $derived.by<{ internal: string[]; public: string[] }>(() => {
		const present: string[] = [];
		for (const round of data.rounds) {
			for (const message of round.messages) {
				if (message.channel && !present.includes(message.channel)) present.push(message.channel);
			}
		}
		const byOrder = (a: string, b: string) => CHANNEL_ORDER.indexOf(a) - CHANNEL_ORDER.indexOf(b);
		return {
			internal: present.filter((c) => !isPublicChannel(c)).sort(byOrder),
			public: present.filter(isPublicChannel).sort(byOrder)
		};
	});
	const roundChannelCounts = $derived.by<Record<string, number>>(() => {
		const c: Record<string, number> = {};
		for (const message of selectedRound.messages) {
			const channel = message.channel || 'unknown';
			c[channel] = (c[channel] || 0) + 1;
		}
		return c;
	});

	// active topic aggregates — filtered by the selected channel, else general
	const activeWeights = $derived(
		selectedChannel && data.topics?.weights_by_channel?.[selectedChannel]
			? data.topics.weights_by_channel[selectedChannel]
			: (data.topics?.weights ?? null)
	);
	const activeInfluence = $derived(
		selectedChannel && data.topics?.influence_by_channel?.[selectedChannel]
			? data.topics.influence_by_channel[selectedChannel]
			: (data.topics?.influence ?? null)
	);
	const channelLabel = $derived(selectedChannel ? channelLabelFor(selectedChannel) : 'general');
	const heatmapInfluence = $derived(
		heatmapMode === 'round' && data.topics?.influence_by_round
			? data.topics.influence_by_round[selectedRoundIndex]
			: activeInfluence
	);
</script>

<div class="h-screen overflow-hidden bg-slate-100 p-2 text-slate-900">
	<div class="grid h-full grid-rows-[40px_auto_minmax(0,1fr)] gap-2">
		<!-- top bar -->
		<header
			class="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3"
		>
			<div class="flex items-center gap-3">
				<ChannelMenu
					internalChannels={channelCatalog.internal}
					publicChannels={channelCatalog.public}
					counts={roundChannelCounts}
					selected={selectedChannel}
					totalMessages={selectedRound.messages.length}
					onSelect={(channel) => (selectedChannel = channel)}
				/>
				<h1 class="text-sm font-semibold">TenantThread · crisis escalation</h1>
				<div class="inline-flex rounded-md border border-slate-200 p-0.5 text-[11px] font-medium">
					<button
						onclick={() => (view = 'dashboard')}
						class={`rounded px-2 py-0.5 ${view === 'dashboard' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
					>
						dashboard
					</button>
					<!-- behavior tab hidden (kept for later); flip to {#if true} to restore -->
					{#if false}
						<button
							onclick={() => (view = 'behavior')}
							class={`rounded px-2 py-0.5 ${view === 'behavior' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
						>
							behavior
						</button>
					{/if}
					<button
						onclick={() => (view = 'graph')}
						class={`rounded px-2 py-0.5 ${view === 'graph' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
					>
						graph
					</button>
				</div>
			</div>
			<div class="flex items-center gap-2">
				<span class="hidden text-xs text-slate-500 sm:inline"
					>{roundCount} rounds · {agentCount} agents</span
				>
				<label class="flex items-center gap-1.5 text-xs text-slate-500">
					<span class="font-medium">round</span>
					<select
						bind:value={selectedRoundIndex}
						class="h-7 w-40 rounded-md border border-slate-300 bg-white px-2 py-0 text-[12px] leading-tight text-slate-900 shadow-sm outline-none focus:border-slate-400 focus:ring-1 focus:ring-slate-400"
					>
						{#each data.rounds as round (round.index)}
							<option value={round.index}
								>{`${round.index} · ${round.timestamp.slice(5, 16).replace('T', ' ')}`}</option
							>
						{/each}
					</select>
				</label>
			</div>
		</header>

		<!-- global topic legend (shared color key; hover to highlight everywhere) -->
		{#if data.topics && view !== 'graph'}
			<div
				class="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px]"
				role="group"
				aria-label="Topics legend"
			>
				<span class="font-semibold text-slate-400 uppercase">topics</span>
				{#each data.topics.labels as label, t (t)}
					<button
						type="button"
						class="inline-flex items-center gap-1.5 transition-opacity"
						style={`opacity:${hoveredTopic === null || hoveredTopic === t ? 1 : 0.3}`}
						onmouseenter={() => (hoveredTopic = t)}
						onmouseleave={() => (hoveredTopic = null)}
						onfocus={() => (hoveredTopic = t)}
						onblur={() => (hoveredTopic = null)}
					>
						<span
							class="h-2.5 w-2.5 rounded-sm"
							style={`background:${topicColor(t, data.topics.keywords?.[t])}`}
						></span>
						<span class="font-medium text-slate-600">T{t}: {label}</span>
					</button>
				{/each}
			</div>
		{/if}

		{#if view === 'dashboard'}
			<!-- main area: [Topics | Messages] over [Event timeline | Word cloud] -->
			<div class="grid min-h-0 grid-rows-[minmax(0,2.4fr)_minmax(0,2fr)] gap-2">
				<!-- top row: topics (wide) + agent heatmaps -->
				<div class="grid min-h-0 grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-2">
					<!-- 1 · overview: topic river (with keywords) or crisis lexicon -->
					<section class="flex min-h-0 flex-col rounded-lg border border-slate-200 bg-white">
						<div class="flex items-center justify-between border-b border-slate-200 px-3 py-2">
							<h2 class="text-[13px] font-semibold text-slate-900">
								{overviewMode === 'river'
									? `Topics — river + keywords · ${channelLabel}`
									: overviewMode === 'lexicon'
										? 'Topics — crisis lexicon — normal vs. crisis language'
										: 'Channels per agent — ring = channel debut'}
							</h2>
							<div
								class="inline-flex rounded-md border border-slate-200 p-0.5 text-[11px] font-medium"
							>
								<button
									onclick={() => (overviewMode = 'river')}
									class={`rounded px-2 py-0.5 ${overviewMode === 'river' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
								>
									river
								</button>
								<button
									onclick={() => (overviewMode = 'lexicon')}
									class={`rounded px-2 py-0.5 ${overviewMode === 'lexicon' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
								>
									lexicon
								</button>
								<button
									onclick={() => (overviewMode = 'channels')}
									class={`rounded px-2 py-0.5 ${overviewMode === 'channels' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
								>
									channels
								</button>
							</div>
						</div>
						<div class="min-h-0 flex-1 p-1">
							{#if overviewMode === 'river'}
								<div class="flex h-full min-h-0">
									<!-- keywords only make sense alongside the river -->
									<div class="w-52 shrink-0 overflow-auto border-r border-slate-200 pr-1">
										{#if data.topics}
											<TopicWordsPanel
												topics={data.topics}
												{selectedKeyword}
												onSelectKeyword={pickKeyword}
											/>
										{/if}
									</div>
									<div class="min-h-0 flex-1 pl-1">
										<TopicRiver
											{data}
											weights={activeWeights}
											selectedIndex={selectedRoundIndex}
											onSelect={(index) => (selectedRoundIndex = index)}
											{hoveredTopic}
										/>
									</div>
								</div>
							{:else if overviewMode === 'lexicon'}
								<LexiconBars
									{data}
									selectedIndex={selectedRoundIndex}
									onSelect={(index) => (selectedRoundIndex = index)}
									{selectedMessageId}
									onSelectMessage={(id) => (selectedMessageId = id)}
								/>
							{:else}
								<ChannelSwimlanes
									{data}
									bind:selectedChannel
									{selectedAgent}
									selectedRound={selectedRoundIndex}
									onPick={pickDot}
									{hoveredTopic}
								/>
							{/if}
						</div>
					</section>

					<!-- 2 · word cloud: its words highlight the event timeline below -->
					<section class="flex min-h-0 flex-col rounded-lg border border-slate-200 bg-white">
						<div class="border-b border-slate-200 px-3 py-2">
							<h2 class="text-[13px] font-semibold text-slate-900">
								Word cloud — round {selectedRoundIndex}{selectedChannel
									? ` · ${channelLabelFor(selectedChannel)}`
									: ''}{selectedAgent ? ` · ${agentShortName(selectedAgent)}` : ''}
							</h2>
						</div>
						<div class="min-h-0 flex-1">
							<WordCloud
								round={selectedRound}
								topics={data.topics}
								{selectedChannel}
								{selectedAgent}
								selectedWords={highlightWords}
								onToggleWord={toggleHighlightWord}
								{hoveredTopic}
							/>
						</div>
					</section>
				</div>

				<!-- bottom row: event timeline (highlighted by the word cloud) + messages -->
				<div class="grid min-h-0 grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-2">
					<section class="flex min-h-0 flex-col rounded-lg border border-slate-200 bg-white">
						<div class="flex items-center gap-3 border-b border-slate-200 px-3 py-2">
							<h2 class="shrink-0 text-[13px] font-semibold text-slate-900">
								Event timeline · click an event for its messages
							</h2>
							{#if highlightWords.length}
								<span class="min-w-0 truncate text-[11px] text-slate-500">
									highlighting: <span class="font-semibold text-blue-600"
										>{highlightWords.join(', ')}</span
									>
								</span>
								<button
									onclick={() => (highlightWords = [])}
									class="ml-auto shrink-0 rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 hover:bg-slate-100"
								>
									clear filter
								</button>
							{/if}
						</div>
						<div class="min-h-0 flex-1 p-2">
							<EventTimeline
								{data}
								{highlightWords}
								{hoveredTopic}
								{selectedRoundIndex}
								selectedEventId={selectedEvent?.event_id ?? null}
								onSelectEvent={(e) => (selectedEvent = e)}
							/>
						</div>
					</section>

					<section class="flex min-h-0 flex-col rounded-lg border border-slate-200 bg-white">
						<div
							class="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-2"
						>
							<h2 class="truncate text-[13px] font-semibold text-slate-900">
								{#if selectedEvent}
									Event · {eventMessages?.length ?? 0} msgs
								{:else}
									Messages — round {selectedRoundIndex}{selectedChannel
										? ` · ${channelLabelFor(selectedChannel)}`
										: ''}{selectedAgent ? ` · ${agentShortName(selectedAgent)}` : ''}
								{/if}
							</h2>
							{#if selectedEvent}
								<button
									onclick={() => (selectedEvent = null)}
									class="shrink-0 rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 hover:bg-slate-100"
								>
									← round
								</button>
							{/if}
						</div>
						<div class="min-h-0 flex-1 px-3 py-2">
							<EvidencePanel
								round={selectedRound}
								messagesOverride={eventMessages}
								title={selectedEvent ? selectedEvent.description : null}
								{colorByAgent}
								{selectedChannel}
								{selectedAgent}
								{selectedMessageId}
								highlightWord={selectedKeyword}
								highlightColor={selectedKeywordColor}
							/>
						</div>
					</section>
				</div>
			</div>
		{:else if view === 'behavior'}
			<div class="grid min-h-0 grid-cols-2 gap-2">
				<section class="flex min-h-0 flex-col rounded-lg border border-slate-200 bg-white">
					<div class="flex items-center justify-between border-b border-slate-200 px-3 py-2">
						<h2 class="text-[13px] font-semibold text-slate-900">
							{heatmapMode === 'theme'
								? 'Dominant topic · agent × round'
								: `Influence · ${heatmapMode === 'round' ? `round ${selectedRoundIndex}` : channelLabel}`}
						</h2>
						<div
							class="inline-flex rounded-md border border-slate-200 p-0.5 text-[10px] font-medium"
						>
							<button
								onclick={() => (heatmapMode = 'aggregate')}
								class={`rounded px-1.5 py-0.5 ${heatmapMode === 'aggregate' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
							>
								aggregate
							</button>
							<button
								onclick={() => (heatmapMode = 'round')}
								class={`rounded px-1.5 py-0.5 ${heatmapMode === 'round' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
							>
								round
							</button>
							<button
								onclick={() => (heatmapMode = 'theme')}
								class={`rounded px-1.5 py-0.5 ${heatmapMode === 'theme' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
							>
								theme
							</button>
						</div>
					</div>
					<div class="min-h-0 flex-1 p-2">
						{#if heatmapMode === 'theme' && data.topics}
							<AgentThemeHeatmap
								rounds={data.rounds}
								agents={data.agent_ids}
								topics={data.topics}
								selectedIndex={selectedRoundIndex}
								onSelect={(index) => (selectedRoundIndex = index)}
							/>
						{:else if data.topics}
							<AgentTopicHeatmap topics={data.topics} influence={heatmapInfluence} />
						{/if}
					</div>
				</section>

				<section class="flex min-h-0 flex-col rounded-lg border border-slate-200 bg-white">
					<div class="border-b border-slate-200 px-3 py-2">
						<h2 class="text-[13px] font-semibold text-slate-900">
							Dominant topic · channel × round
						</h2>
					</div>
					<div class="min-h-0 flex-1 p-2">
						{#if data.topics}
							<ChannelThemeHeatmap
								rounds={data.rounds}
								topics={data.topics}
								selectedIndex={selectedRoundIndex}
								onSelect={(index) => (selectedRoundIndex = index)}
							/>
						{/if}
					</div>
				</section>
			</div>
		{:else if view === 'graph'}
			<section class="flex min-h-0 flex-col rounded-lg border border-slate-200 bg-white">
				<div class="min-h-0 flex-1 p-2">
					<AgentGraph
						{data}
						{selectedRoundIndex}
						onSelectRound={(index) => (selectedRoundIndex = index)}
						bind:selection={graphSelection}
					/>
				</div>
			</section>
		{/if}
	</div>
</div>
