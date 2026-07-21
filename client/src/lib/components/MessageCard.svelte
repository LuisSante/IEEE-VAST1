<script lang="ts">
	import * as Card from '$lib/components/ui/card/index.js';
	import type { VisualizationMessage } from '$lib/types/types';
	import { cn } from '$lib/utils';
	import { UNKNOWN_AGENT_COLOR, isHighlightedTimestamp, channelLabel } from '$lib/constants';

	let {
		message,
		roundTimestamp,
		colorByAgent,
		selected = false,
		highlightWord = null,
		highlightColor = '#000'
	}: {
		message: VisualizationMessage;
		roundTimestamp: string;
		colorByAgent: Record<string, string>;
		selected?: boolean;
		/** topic keyword to paint wherever it appears in the message */
		highlightWord?: string | null;
		highlightColor?: string;
	} = $props();

	const timestamp = $derived(message.timestamp || roundTimestamp);
	const highlighted = $derived(isHighlightedTimestamp(timestamp));
	const internalStateEntries = $derived(
		Object.entries(message.internal_state || {}).filter(([, value]) => value)
	);

	function formatRecipients(recipients: string[]): string {
		return recipients.length === 0 ? 'none' : recipients.join(', ');
	}

	// split text so occurrences of the selected keyword (whole word, any case) are marked
	function segments(text: string): { text: string; match: boolean }[] {
		const w = highlightWord;
		if (!w) return [{ text, match: false }];
		const esc = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		const lw = w.toLowerCase();
		return text
			.split(new RegExp(`(\\b${esc}\\b)`, 'ig'))
			.map((p) => ({ text: p, match: p.toLowerCase() === lw }));
	}
</script>

{#snippet hl(text: string)}{#each segments(text) as seg, i (i)}{#if seg.match}<mark
			style={`background:${highlightColor}59;color:inherit;padding:0 1px;border-radius:2px`}
			>{seg.text}</mark
		>{:else}{seg.text}{/if}{/each}{/snippet}

<Card.Root
	class={cn(
		'gap-0 rounded-lg border px-3 py-3 shadow-none',
		selected
			? 'border-slate-900 bg-white ring-2 ring-slate-900'
			: highlighted
				? 'border-red-400 bg-red-50 ring-1 ring-red-300'
				: 'border-slate-200 bg-white'
	)}
>
	<div class="mb-2 flex items-center gap-2 text-[13px]">
		<span
			class="h-2.5 w-2.5 rounded-full"
			style={`background:${colorByAgent[message.agent_id || ''] || UNKNOWN_AGENT_COLOR}`}
		></span>
		<strong>{message.agent_id || 'unknown_agent'}</strong>
		{#if message.message_id}
			<span class="ml-auto font-mono text-[11px] text-slate-400">{message.message_id}</span>
		{/if}
	</div>
	<div class="mb-2 flex flex-wrap gap-x-3.5 gap-y-2 text-xs font-medium text-slate-500">
		<span class:text-amber-700={highlighted}>{timestamp}</span>
		<span>CHANNEL: {message.channel ? channelLabel(message.channel) : 'unknown channel'} |</span>
		<span>to: {formatRecipients(message.recipients)}</span>
		{#if message.responding_to}
			<span class="font-mono text-slate-400">↳ replying to: {message.responding_to}</span>
		{/if}
	</div>
	<p class="text-sm leading-6 break-words">{@render hl(message.message)}</p>

	{#if internalStateEntries.length > 0}
		<details class="mt-2.5 border-t border-slate-200 pt-2.5">
			<summary class="cursor-pointer text-xs font-bold text-slate-500">internal_state</summary>
			<div class="space-y-2.5">
				{#each internalStateEntries as [key, value] (key)}
					<div class="pt-2">
						<span
							class="mb-1 block text-[11px] font-semibold tracking-wide text-slate-500 uppercase"
						>
							{key}
						</span>
						<p class="text-sm leading-6 break-words">{@render hl(value ?? '')}</p>
					</div>
				{/each}
			</div>
		</details>
	{/if}
</Card.Root>
