<script lang="ts">
	import { Button } from '$lib/components/ui/button/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';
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
		class="h-auto w-full justify-between gap-2 px-2.5 py-2 font-normal"
	>
		<span class="flex min-w-0 items-center gap-2">
			<span
				class="h-2 w-2 shrink-0 rounded-full"
				style={`background:${isPublicChannel(channel) ? CHANNEL_DOT.public : CHANNEL_DOT.internal}`}
			></span>
			<span class="truncate font-mono text-[12px]">{channel}</span>
		</span>
		<span class={cn('text-xs tabular-nums', active ? 'text-slate-300' : 'text-slate-400')}>
			{counts[channel] || 0}
		</span>
	</Button>
{/snippet}

<nav class="hidden min-h-0 flex-col overflow-hidden border-r border-slate-200 bg-white lg:flex">
	<div class="border-b border-slate-200 px-4 py-4">
		<h2 class="text-base leading-5 font-semibold">Channels</h2>
	</div>
	<div class="min-h-0 flex-1 space-y-4 overflow-auto px-3 py-3">
		<Button
			variant={selected === null ? 'default' : 'ghost'}
			onclick={() => onSelect(null)}
			class="h-auto w-full justify-between px-2.5 py-2"
		>
			<span class="text-[13px] font-medium">All channels</span>
			<Badge variant="secondary" class="tabular-nums">{totalMessages}</Badge>
		</Button>

		<div>
			<p class="mb-1.5 px-1 text-[11px] font-bold tracking-wide text-slate-400 uppercase">
				Internal
			</p>
			<div class="space-y-0.5">
				{#each internalChannels as channel (channel)}
					{@render channelButton(channel)}
				{/each}
			</div>
		</div>

		<div>
			<p
				class="mb-1.5 flex items-center gap-1.5 px-1 text-[11px] font-bold tracking-wide text-slate-400 uppercase"
			>
				<span class="h-2 w-2 rounded-full bg-orange-500"></span>
				Public · FleX
			</p>
			<div class="space-y-0.5">
				{#each publicChannels as channel (channel)}
					{@render channelButton(channel)}
				{/each}
			</div>
		</div>
	</div>
</nav>
