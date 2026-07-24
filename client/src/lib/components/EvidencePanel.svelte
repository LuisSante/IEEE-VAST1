<script lang="ts">
	import MessageCard from '$lib/components/MessageCard.svelte';
	import type { VisualizationMessage, VisualizationRound } from '$lib/types/types';

	let {
		round,
		colorByAgent,
		selectedChannel = null,
		selectedAgent = null,
		selectedMessageId = null,
		highlightWord = null,
		highlightColor = '#000',
		highlightWords = [],
		messagesOverride = null,
		title = null
	}: {
		round: VisualizationRound;
		colorByAgent: Record<string, string>;
		selectedChannel?: string | null;
		/** pin the list to one agent's messages (from the channels overview). */
		selectedAgent?: string | null;
		selectedMessageId?: string | null;
		highlightWord?: string | null;
		highlightColor?: string;
		/** word-cloud selection to paint wherever it appears in the messages */
		highlightWords?: string[];
		/** explicit message list (e.g. a selected event); overrides the round view */
		messagesOverride?: VisualizationMessage[] | null;
		/** header text when showing an override list */
		title?: string | null;
	} = $props();

	// override list (an event's messages) wins over the round's own messages
	const messages = $derived.by<VisualizationMessage[]>(() =>
		messagesOverride
			? [...messagesOverride].sort((a, b) => (a.timestamp || '').localeCompare(b.timestamp || ''))
			: [...round.messages]
					.filter((m) => !selectedChannel || m.channel === selectedChannel)
					.filter((m) => !selectedAgent || m.agent_id === selectedAgent)
					.sort((a, b) =>
						(a.timestamp || round.timestamp).localeCompare(b.timestamp || round.timestamp)
					)
	);

	let listEl: HTMLDivElement | undefined;

	// scroll the message picked in the reply graph into view (instant — 'smooth'
	// relies on rAF, which is throttled when the window isn't focused)
	$effect(() => {
		const id = selectedMessageId;
		if (!id || !listEl) return;
		listEl.querySelector(`[data-mid="${id}"]`)?.scrollIntoView({ block: 'center' });
	});
</script>

<div class="flex h-full min-h-0 flex-col">
	<div class="flex items-baseline justify-between px-1 pb-1.5">
		<span class="truncate text-[11px] text-slate-500"
			>{title ?? round.headline ?? round.timestamp}</span
		>
		<span class="shrink-0 text-[11px] text-slate-400">{messages.length} msgs</span>
	</div>
	<div bind:this={listEl} class="min-h-0 flex-1 space-y-1.5 overflow-auto pr-1">
		{#if messages.length === 0}
			<p class="py-4 text-center text-xs text-slate-400">No messages in this round.</p>
		{:else}
			{#each messages as message (message.message_id)}
				<div data-mid={message.message_id}>
					<MessageCard
						{message}
						roundTimestamp={round.timestamp}
						{colorByAgent}
						selected={message.message_id === selectedMessageId}
						{highlightWord}
						{highlightColor}
						{highlightWords}
					/>
				</div>
			{/each}
		{/if}
	</div>
</div>
