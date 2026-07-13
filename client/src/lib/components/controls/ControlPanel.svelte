<script lang="ts">
	import { Button } from '$lib/components/ui/button/index.js';
	import { cn } from '$lib/utils';
	import { CHANNEL_DOT, isPublicChannel } from '$lib/constants';

	let {
		internalChannels,
		publicChannels,
		counts,
		selected,
		totalMessages,
		onSelect
	}: {
		internalChannels: string[];
		publicChannels: string[];
		counts: Record<string, number>;
		selected: string | null;
		totalMessages: number;
		onSelect: (channel: string | null) => void;
	} = $props();
</script>

{#snippet channelButton(channel: string)}
	{@const active = selected === channel}
	<Button
		variant={active ? 'default' : 'ghost'}
		onclick={() => onSelect(channel)}
		class="h-auto w-full justify-between gap-2 px-2 py-1.5 font-normal"
	>
		<span class="flex min-w-0 items-center gap-1.5">
			<span
				class="h-2 w-2 shrink-0 rounded-full"
				style={`background:${isPublicChannel(channel) ? CHANNEL_DOT.public : CHANNEL_DOT.internal}`}
			></span>
			<span class="truncate font-mono text-[11px]">{channel}</span>
		</span>
		<span class={cn('text-[11px] tabular-nums', active ? 'text-slate-300' : 'text-slate-400')}>
			{counts[channel] || 0}
		</span>
	</Button>
{/snippet}

<div class="flex h-full min-h-0 flex-col gap-3 overflow-auto">
	<Button
		variant={selected === null ? 'default' : 'ghost'}
		onclick={() => onSelect(null)}
		class="h-auto w-full justify-between px-2 py-1.5"
	>
		<span class="text-xs font-medium">Todos</span>
		<span class="text-[11px] tabular-nums text-slate-400">{totalMessages}</span>
	</Button>

	<div>
		<p class="mb-1 px-1 text-[10px] font-bold tracking-wide text-slate-400 uppercase">Internal</p>
		<div class="space-y-0.5">
			{#each internalChannels as channel (channel)}
				{@render channelButton(channel)}
			{/each}
		</div>
	</div>

	<div>
		<p class="mb-1 flex items-center gap-1.5 px-1 text-[10px] font-bold tracking-wide text-slate-400 uppercase">
			<span class="h-1.5 w-1.5 rounded-full bg-orange-500"></span>Public · FleX
		</p>
		<div class="space-y-0.5">
			{#each publicChannels as channel (channel)}
				{@render channelButton(channel)}
			{/each}
		</div>
	</div>
</div>
