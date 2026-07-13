<script lang="ts">
	import type { VisualizationData } from '$lib/types/types';
	import { CHANNEL_ORDER, buildAgentColorMap, isPublicChannel } from '$lib/constants';
	import TopicRiver from '$lib/components/charts/TopicRiver.svelte';
	import MessageGraph from '$lib/components/charts/MessageGraph.svelte';
	import AgentTopicHeatmap from '$lib/components/charts/AgentTopicHeatmap.svelte';
	import DissonanceHeatmap from '$lib/components/charts/DissonanceHeatmap.svelte';
	import EnvironmentContextPanel from '$lib/components/EnvironmentContextPanel.svelte';
	import TopicWordsPanel from '$lib/components/TopicWordsPanel.svelte';
	import EvidencePanel from '$lib/components/EvidencePanel.svelte';
	import ChannelMenu from '$lib/components/controls/ChannelMenu.svelte';

	let { data }: { data: VisualizationData } = $props();

	// Shared selection — the timeline (panel 5) is the master selector,
	// the control panel (panel 1) filters by channel across panels 2·3·4.
	let selectedRoundIndex = $state(0);
	let selectedChannel = $state<string | null>(null);
	let selectedMessageId = $state<string | null>(null);
	let overviewMode = $state<'river' | 'graph'>('river');
	let heatmapMode = $state<'aggregate' | 'round' | 'dissonance'>('aggregate');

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
	<div class="grid h-full grid-rows-[40px_minmax(0,1fr)_340px] gap-2">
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

		<!-- main area: control | overview | detail -->
		<div class="grid min-h-0 grid-cols-[210px_minmax(0,1fr)_500px] gap-2">
			<!-- 1 · latent factors (top words) -->
			<section class="flex min-h-0 flex-col rounded-lg border border-slate-200 bg-white">
				<div class="border-b border-slate-200 px-3 py-2">
					<h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
						1 · Latent factors
					</h2>
				</div>
				<div class="min-h-0 flex-1 p-2">
					{#if data.topics}
						<TopicWordsPanel topics={data.topics} />
					{/if}
				</div>
			</section>

			<!-- 2 · overview -->
			<section class="flex min-h-0 flex-col rounded-lg border border-slate-200 bg-white">
				<div class="flex items-center justify-between border-b border-slate-200 px-3 py-2">
					<h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
						2 · Overview — {overviewMode === 'river'
							? `topic river · ${channelLabel}`
							: `reply graph · round ${selectedRoundIndex}`}
					</h2>
					<div class="inline-flex rounded-md border border-slate-200 p-0.5 text-[11px] font-medium">
						<button
							onclick={() => (overviewMode = 'river')}
							class={`rounded px-2 py-0.5 ${overviewMode === 'river' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
						>
							river
						</button>
						<button
							onclick={() => (overviewMode = 'graph')}
							class={`rounded px-2 py-0.5 ${overviewMode === 'graph' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
						>
							graph
						</button>
					</div>
				</div>
				<div class="min-h-0 flex-1 p-1">
					{#if overviewMode === 'river'}
						<TopicRiver
							{data}
							weights={activeWeights}
							selectedIndex={selectedRoundIndex}
							onSelect={(index) => (selectedRoundIndex = index)}
						/>
					{:else}
						<MessageGraph
							{data}
							selectedIndex={selectedRoundIndex}
							{selectedChannel}
							{selectedMessageId}
							onSelectMessage={(id) => (selectedMessageId = id)}
						/>
					{/if}
				</div>
			</section>

			<!-- detail column: channel flow + evidence -->
			<div class="grid min-h-0 grid-rows-2 gap-2">
				<!-- 3 · channel flow -->
				<section class="flex min-h-0 flex-col rounded-lg border border-slate-200 bg-white">
					<div class="border-b border-slate-200 px-3 py-2">
						<h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
							3 · Context (environment)
						</h2>
					</div>
					<div class="min-h-0 flex-1 p-3">
						<EnvironmentContextPanel environmentContext={selectedRound.environment_context} />
					</div>
				</section>

				<!-- 4 · evidence -->
				<section class="flex min-h-0 flex-col rounded-lg border border-slate-200 bg-white">
					<div class="flex items-center justify-between border-b border-slate-200 px-3 py-2">
						<h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
							4 · {heatmapMode === 'dissonance'
								? 'Dissonance agent × round'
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
						{:else if data.topics}
							<AgentTopicHeatmap topics={data.topics} influence={heatmapInfluence} />
						{/if}
					</div>
				</section>
			</div>
		</div>

		<!-- 5 · messages of the selected round (channel-filtered, internal_state accordion) -->
		<section class="flex min-h-0 flex-col rounded-lg border border-slate-200 bg-white">
			<div class="border-b border-slate-200 px-3 py-2">
				<h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
					5 · Messages — round {selectedRoundIndex}{selectedChannel ? ` · ${selectedChannel}` : ''}
				</h2>
			</div>
			<div class="min-h-0 flex-1 px-3 py-2">
				<EvidencePanel round={selectedRound} {colorByAgent} {selectedChannel} {selectedMessageId} />
			</div>
		</section>
	</div>
</div>
