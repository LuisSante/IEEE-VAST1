<script lang="ts">
	import * as Card from '$lib/components/ui/card/index.js';
	import type { VisualizationParticipant } from '$lib/types/types';
	import { UNKNOWN_AGENT_COLOR } from '$lib/constants';

	let {
		participants,
		colorByAgent
	}: {
		participants: VisualizationParticipant[];
		colorByAgent: Record<string, string>;
	} = $props();

	function participantEntries(participant: VisualizationParticipant): Array<[string, string]> {
		return (
			[
				['label', participant.agent_label],
				['role', participant.agent_role],
				['declared_action', participant.declared_action],
				['sentiment_at_turn', participant.sentiment_at_turn],
				['action_classification', participant.action_classification]
			] as Array<[string, string | null]>
		).filter((entry): entry is [string, string] => Boolean(entry[1]));
	}
</script>

<div class="flex h-full min-h-0 min-w-[260px] flex-[1.1] flex-col border-l border-slate-200">
	<div class="flex items-center justify-between gap-4 border-b border-slate-200 px-4 py-4">
		<h2 class="text-base leading-5 font-semibold">Participant Signals</h2>
	</div>

	<div class="min-h-0 flex-1 overflow-auto px-4 py-4">
		{#if participants.length === 0}
			<p class="py-6 text-slate-500">No participant signals for this round.</p>
		{:else}
			<div class="space-y-2.5">
				{#each participants as participant, index (participant.agent_id ?? index)}
					<Card.Root class="gap-0 rounded-lg border-slate-200 px-3 py-3 shadow-none">
						<h3 class="mb-2 flex items-center gap-2 text-sm font-semibold">
							<span
								class="h-2.5 w-2.5 rounded-full"
								style={`background:${colorByAgent[participant.agent_id || ''] || UNKNOWN_AGENT_COLOR}`}
							></span>
							{participant.agent_id || 'unknown_agent'}
						</h3>
						<dl class="m-0">
							{#each participantEntries(participant) as [label, value] (label)}
								<dt
									class="mb-1 block text-[11px] font-extrabold tracking-wide text-slate-500 uppercase"
								>
									{label}
								</dt>
								<dd class="mb-2 text-[13px] leading-[1.45] break-words text-slate-700 last:mb-0">
									{value}
								</dd>
							{/each}
						</dl>
					</Card.Root>
				{/each}
			</div>
		{/if}
	</div>
</div>
