<script lang="ts">
	import MessageCard from '$lib/components/MessageCard.svelte';
	import type { VisualizationMessage, VisualizationRound } from '$lib/types/types';

	let {
		round,
		colorByAgent,
		selectedChannel = null
	}: {
		round: VisualizationRound;
		colorByAgent: Record<string, string>;
		selectedChannel?: string | null;
	} = $props();

	const messages = $derived.by<VisualizationMessage[]>(() =>
		[...round.messages]
			.filter((m) => !selectedChannel || m.channel === selectedChannel)
			.sort((a, b) =>
				(a.timestamp || round.timestamp).localeCompare(b.timestamp || round.timestamp)
			)
	);
</script>

<div class="flex h-full min-h-0 flex-col">
	<div class="flex items-baseline justify-between px-1 pb-1.5">
		<span class="truncate text-[11px] text-slate-500">{round.headline || round.timestamp}</span>
		<span class="shrink-0 text-[11px] text-slate-400">{messages.length} msgs</span>
	</div>
	<div class="min-h-0 flex-1 space-y-1.5 overflow-auto pr-1">
		{#if messages.length === 0}
			<p class="py-4 text-center text-xs text-slate-400">Sin mensajes en este round.</p>
		{:else}
			{#each messages as message (message.message_id)}
				<MessageCard {message} roundTimestamp={round.timestamp} {colorByAgent} />
			{/each}
		{/if}
	</div>
</div>
