<script lang="ts">
	import type { VisualizationData } from '$lib/types/types';
	import { CHANNEL_ORDER, buildAgentColorMap, isPublicChannel } from '$lib/constants';
	import { topicColor } from '$lib/topicColors';
	import TopicRiver from '$lib/components/charts/TopicRiver.svelte';
	import LexiconBars from '$lib/components/charts/LexiconBars.svelte';
	import AgentTopicHeatmap from '$lib/components/charts/AgentTopicHeatmap.svelte';
	import DissonanceHeatmap from '$lib/components/charts/DissonanceHeatmap.svelte';
	import AgentThemeHeatmap from '$lib/components/charts/AgentThemeHeatmap.svelte';
	import ChannelThemeHeatmap from '$lib/components/charts/ChannelThemeHeatmap.svelte';
	import EnvironmentContextPanel from '$lib/components/EnvironmentContextPanel.svelte';
	import ChannelSwimlanes from '$lib/components/charts/ChannelSwimlanes.svelte';
	import TopicWordsPanel from '$lib/components/TopicWordsPanel.svelte';
	import EvidencePanel from '$lib/components/EvidencePanel.svelte';
	import EventTimeline from '$lib/components/charts/EventTimeline.svelte';
	import AgentGraph from '$lib/components/charts/AgentGraph.svelte';
	import AgentSankey from '$lib/components/charts/AgentSankey.svelte';
	import RoundSankey from '$lib/components/charts/RoundSankey.svelte';
	import ChannelMenu from '$lib/components/controls/ChannelMenu.svelte';

	let { data }: { data: VisualizationData } = $props();

	// Shared selection — the timeline (panel 5) is the master selector,
	// the control panel (panel 1) filters by channel across panels 2·3·4.
	let selectedRoundIndex = $state(0);
	let selectedChannel = $state<string | null>(null);
	let selectedMessageId = $state<string | null>(null);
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
	let overviewMode = $state<'river' | 'lexicon'>('river');
	let contextMode = $state<'context' | 'channels'>('context');
	let view = $state<'dashboard' | 'events' | 'graph' | 'sankey' | 'volume'>('dashboard');
	let heatmapMode = $state<'aggregate' | 'round' | 'dissonance' | 'theme'>('aggregate');

	const roundCount = $derived(data.rounds.length);
	const agentCount = $derived(data.agent_ids.length);
	const selectedRound = $derived(data.rounds[selectedRoundIndex]);
	const colorByAgent = $derived(buildAgentColorMap(data.agent_ids));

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
	const channelLabel = $derived(selectedChannel ?? 'general');
	const heatmapInfluence = $derived(
		heatmapMode === 'round' && data.topics?.influence_by_round
			? data.topics.influence_by_round[selectedRoundIndex]
			: activeInfluence
	);
</script>

<div class="h-screen overflow-hidden bg-slate-100 p-2 text-slate-900">
	<div class="grid h-full grid-rows-[40px_minmax(0,1fr)] gap-2">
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
					<button
						onclick={() => (view = 'events')}
						class={`rounded px-2 py-0.5 ${view === 'events' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
					>
						events
					</button>
					<button
						onclick={() => (view = 'graph')}
						class={`rounded px-2 py-0.5 ${view === 'graph' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
					>
						graph
					</button>
					<button
						onclick={() => (view = 'sankey')}
						class={`rounded px-2 py-0.5 ${view === 'sankey' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
					>
						sankey
					</button>
					<button
						onclick={() => (view = 'volume')}
						class={`rounded px-2 py-0.5 ${view === 'volume' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
					>
						volume
					</button>
				</div>
			</div>
			<div class="flex items-center gap-2">
				<span class="hidden text-xs text-slate-400 sm:inline">{roundCount} rounds · {agentCount} agents</span>
				<label class="flex items-center gap-1.5 text-xs text-slate-500">
					<span class="font-medium">round</span>
					<select
						bind:value={selectedRoundIndex}
						class="h-7 w-40 rounded-md border border-slate-300 bg-white px-2 py-0 text-[12px] leading-tight text-slate-900 shadow-sm outline-none focus:border-slate-400 focus:ring-1 focus:ring-slate-400"
					>
						{#each data.rounds as round (round.index)}
							<option value={round.index}>{`${round.index} · ${round.timestamp.slice(5, 16).replace('T', ' ')}`}</option>
						{/each}
					</select>
				</label>
			</div>
		</header>

		{#if view === 'dashboard'}
		<!-- main area: [Topics | Influence] over [Context | Messages | Channel] -->
		<div class="grid min-h-0 grid-rows-[minmax(0,3fr)_minmax(0,2fr)] gap-2">
			<!-- top row: topics (wide) + agent heatmaps -->
			<div class="grid min-h-0 grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-2">
			<!-- 1 · overview: topic river (with keywords) or crisis lexicon -->
			<section class="flex min-h-0 flex-col rounded-lg border border-slate-200 bg-white">
				<div class="flex items-center justify-between border-b border-slate-200 px-3 py-2">
					<h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
						1 · Topics — {overviewMode === 'river'
							? `river + keywords · ${channelLabel}`
							: 'crisis lexicon — normal vs. crisis language'}
					</h2>
					<div class="inline-flex rounded-md border border-slate-200 p-0.5 text-[11px] font-medium">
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
								/>
							</div>
						</div>
					{:else}
						<LexiconBars
							{data}
							selectedIndex={selectedRoundIndex}
							onSelect={(index) => (selectedRoundIndex = index)}
							{selectedMessageId}
							onSelectMessage={(id) => (selectedMessageId = id)}
						/>
					{/if}
				</div>
			</section>

			<!-- 2 · context (environment) / channels-per-agent swimlanes -->
			<section class="flex min-h-0 flex-col rounded-lg border border-slate-200 bg-white">
				<div class="flex items-center justify-between border-b border-slate-200 px-3 py-2">
					<h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
						2 · {contextMode === 'context'
							? 'Context (environment)'
							: 'Channels per agent — ring = channel debut'}
					</h2>
					<div class="inline-flex rounded-md border border-slate-200 p-0.5 text-[11px] font-medium">
						<button
							onclick={() => (contextMode = 'context')}
							class={`rounded px-2 py-0.5 ${contextMode === 'context' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
						>
							context
						</button>
						<button
							onclick={() => (contextMode = 'channels')}
							class={`rounded px-2 py-0.5 ${contextMode === 'channels' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
						>
							channels
						</button>
					</div>
				</div>
				<div class="min-h-0 flex-1 {contextMode === 'context' ? 'p-3' : 'p-1'}">
					{#if contextMode === 'context'}
						<EnvironmentContextPanel environmentContext={selectedRound.environment_context} />
					{:else}
						<ChannelSwimlanes {data} bind:selectedChannel />
					{/if}
				</div>
			</section>
			</div>

			<!-- bottom row: influence + channel + messages -->
			<div class="grid min-h-0 grid-cols-3 gap-2">
				<!-- 3 · agent heatmaps: influence / dissonance / dominant topic -->
				<section class="flex min-h-0 flex-col rounded-lg border border-slate-200 bg-white">
					<div class="flex items-center justify-between border-b border-slate-200 px-3 py-2">
						<h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
							3 · {heatmapMode === 'dissonance'
								? 'Dissonance agent × round'
								: heatmapMode === 'theme'
									? 'Dominant topic · agent × round'
									: `Influence · ${heatmapMode === 'round' ? `round ${selectedRoundIndex}` : channelLabel}`}
						</h2>
						<div class="inline-flex rounded-md border border-slate-200 p-0.5 text-[10px] font-medium">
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
								onclick={() => (heatmapMode = 'dissonance')}
								class={`rounded px-1.5 py-0.5 ${heatmapMode === 'dissonance' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
							>
								dissonance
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
						{#if heatmapMode === 'dissonance' && data.dissonance}
							<DissonanceHeatmap
								dissonance={data.dissonance}
								rounds={data.rounds}
								selectedIndex={selectedRoundIndex}
								onSelect={(index) => (selectedRoundIndex = index)}
								lang="en"
							/>
						{:else if heatmapMode === 'theme' && data.topics}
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

				<!-- 5 · dominant topic · channel × round -->
				<section class="flex min-h-0 flex-col rounded-lg border border-slate-200 bg-white">
					<div class="border-b border-slate-200 px-3 py-2">
						<h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
							5 · Dominant topic · channel × round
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

				<!-- 4 · messages of the selected round -->
				<section class="flex min-h-0 flex-col rounded-lg border border-slate-200 bg-white">
					<div class="border-b border-slate-200 px-3 py-2">
						<h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
							4 · Messages — round {selectedRoundIndex}{selectedChannel ? ` · ${selectedChannel}` : ''}
						</h2>
					</div>
					<div class="min-h-0 flex-1 px-3 py-2">
						<EvidencePanel
						round={selectedRound}
						{colorByAgent}
						{selectedChannel}
						{selectedMessageId}
						highlightWord={selectedKeyword}
						highlightColor={selectedKeywordColor}
					/>
					</div>
				</section>
			</div>
		</div>
		{:else if view === 'events'}
			<section class="flex min-h-0 flex-col rounded-lg border border-slate-200 bg-white">
				<div class="border-b border-slate-200 px-3 py-2">
					<h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
						Event timeline · events by channel
					</h2>
				</div>
				<div class="min-h-0 flex-1 p-2">
					<EventTimeline {data} />
				</div>
			</section>
		{:else if view === 'graph'}
			<section class="flex min-h-0 flex-col rounded-lg border border-slate-200 bg-white">
				<div class="border-b border-slate-200 px-3 py-2">
					<h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
						Communication graph · round {selectedRoundIndex}
					</h2>
				</div>
				<div class="min-h-0 flex-1 p-2">
					<AgentGraph
						{data}
						{selectedRoundIndex}
						onSelectRound={(index) => (selectedRoundIndex = index)}
					/>
				</div>
			</section>
		{:else if view === 'sankey'}
			<section class="flex min-h-0 flex-col rounded-lg border border-slate-200 bg-white">
				<div class="border-b border-slate-200 px-3 py-2">
					<h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
						Message flow · sender → channel → recipient
					</h2>
				</div>
				<div class="min-h-0 flex-1 p-2">
					<AgentSankey {data} />
				</div>
			</section>
		{:else}
			<section class="flex min-h-0 flex-col rounded-lg border border-slate-200 bg-white">
				<div class="border-b border-slate-200 px-3 py-2">
					<h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
						Channel flow · rounds as sankey columns
					</h2>
				</div>
				<div class="min-h-0 flex-1 p-2">
					<RoundSankey
						{data}
						{selectedRoundIndex}
						onSelectRound={(index) => (selectedRoundIndex = index)}
					/>
				</div>
			</section>
		{/if}
	</div>
</div>
