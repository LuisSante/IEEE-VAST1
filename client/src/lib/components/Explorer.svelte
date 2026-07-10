<script lang="ts">
	import type { VisualizationData, VisualizationMessage } from '$lib/types/types';
	import { CHANNEL_ORDER, buildAgentColorMap, isPublicChannel } from '$lib/constants';
	import ChannelSidebar from '$lib/components/controls/ChannelSidebar.svelte';
	import MessagesPanel from '$lib/components/MessagesPanel.svelte';
	import EnvironmentPanel from '$lib/components/EnvironmentPanel.svelte';
	import ParticipantSignals from '$lib/components/ParticipantSignals.svelte';
	import AgentMessagesChart from '$lib/components/charts/AgentMessagesChart.svelte';

	let { data }: { data: VisualizationData } = $props();

	let selectedRoundIndex = $state(0);
	let selectedChannel = $state<string | null>(null);

	const selectedRound = $derived(data.rounds[selectedRoundIndex]);
	const colorByAgent = $derived(buildAgentColorMap(data.agent_ids));

	const channelCatalog = $derived.by<{ internal: string[]; public: string[] }>(() => {
		const present: string[] = [];
		for (const round of data.rounds) {
			for (const message of round.messages) {
				if (message.channel && !present.includes(message.channel)) present.push(message.channel);
			}
		}
		const byOrder = (a: string, b: string): number =>
			CHANNEL_ORDER.indexOf(a) - CHANNEL_ORDER.indexOf(b);
		return {
			internal: present.filter((channel) => !isPublicChannel(channel)).sort(byOrder),
			public: present.filter(isPublicChannel).sort(byOrder)
		};
	});

	const roundChannelCounts = $derived.by<Record<string, number>>(() => {
		const counts: Record<string, number> = {};
		for (const message of selectedRound.messages) {
			const channel = message.channel || 'unknown_channel';
			counts[channel] = (counts[channel] || 0) + 1;
		}
		return counts;
	});

	const sortedMessages = $derived.by<VisualizationMessage[]>(() =>
		[...selectedRound.messages]
			.filter((message) => !selectedChannel || message.channel === selectedChannel)
			.sort((a, b) =>
				(a.timestamp || selectedRound.timestamp).localeCompare(
					b.timestamp || selectedRound.timestamp
				)
			)
	);
</script>

<div class="h-screen overflow-hidden bg-slate-100 text-slate-900">
	<main class="grid h-screen grid-rows-[minmax(0,1fr)_280px] overflow-hidden">
		<div class="grid min-h-0 grid-cols-1 overflow-hidden lg:grid-cols-[212px_minmax(0,1fr)_680px]">
			<ChannelSidebar
				internalChannels={channelCatalog.internal}
				publicChannels={channelCatalog.public}
				counts={roundChannelCounts}
				selected={selectedChannel}
				totalMessages={selectedRound.messages.length}
				onSelect={(channel) => (selectedChannel = channel)}
			/>

			<MessagesPanel
				round={selectedRound}
				messages={sortedMessages}
				{selectedChannel}
				{colorByAgent}
			/>

			<aside
				class="min-h-0 overflow-hidden border-t border-slate-200 bg-white lg:border-t-0 lg:border-l"
			>
				<div class="flex h-full min-h-0">
					<EnvironmentPanel environmentContext={selectedRound.environment_context} />
					<ParticipantSignals participants={selectedRound.participants} {colorByAgent} />
				</div>
			</aside>
		</div>

		<AgentMessagesChart
			{data}
			{colorByAgent}
			selectedIndex={selectedRoundIndex}
			{selectedChannel}
			onSelect={(index) => (selectedRoundIndex = index)}
		/>
	</main>
</div>
