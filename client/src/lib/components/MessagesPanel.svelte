<script lang="ts">
	import MessageCard from '$lib/components/MessageCard.svelte';
	import type { VisualizationMessage, VisualizationRound } from '$lib/types/types';
	import { isHighlightedTimestamp } from '$lib/constants';

	let {
		round,
		messages,
		selectedChannel,
		colorByAgent
	}: {
		round: VisualizationRound;
		messages: VisualizationMessage[];
		selectedChannel: string | null;
		colorByAgent: Record<string, string>;
	} = $props();
</script>

<section class="min-h-0 overflow-hidden bg-white">
	<div class="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
		<div>
			<h1
				class:text-amber-700={isHighlightedTimestamp(round.timestamp)}
				class="text-base leading-5 font-semibold"
			>
				{round.timestamp}
			</h1>
			<p class="mt-1 max-w-[76ch] text-xs leading-[1.35] text-slate-500">{round.headline || ''}</p>
		</div>
		<span class="text-xs font-medium whitespace-nowrap text-slate-500">
			{messages.length}{selectedChannel ? ` / ${round.messages.length}` : ''} messages{selectedChannel
				? ` · ${selectedChannel}`
				: ''}
		</span>
	</div>

	<div class="h-[calc(100%-65px)] overflow-auto px-[22px] pb-7">
		{#if messages.length === 0}
			<p class="py-6 text-slate-500">
				{selectedChannel
					? `No messages on ${selectedChannel} for this round.`
					: 'No messages for this round.'}
			</p>
		{:else}
			<div class="space-y-2.5">
				{#each messages as message, index (index)}
					<MessageCard {message} roundTimestamp={round.timestamp} {colorByAgent} />
				{/each}
			</div>
		{/if}
	</div>
</section>
