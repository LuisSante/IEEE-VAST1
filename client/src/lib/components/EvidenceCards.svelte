<script lang="ts">
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import type { AgentRoundSelection, DissonancePair, Question2Markers } from '$lib/types/types';

	let {
		pairs,
		markers,
		hours = [],
		selection = null,
		onClear
	}: {
		pairs: DissonancePair[];
		markers: Question2Markers;
		/** round timestamps, to label the selected round even when it has no pairs. */
		hours?: string[];
		/** heatmap/trajectory/legend click → show that item's internal_state ↔ content. */
		selection?: AgentRoundSelection | null;
		onClear: () => void;
	} = $props();

	function shortName(id: string): string {
		return id.replace(/_agent$/, '');
	}
	function hourLabel(p: DissonancePair): string {
		return p.hour.replace('T', ' · ').slice(0, 18);
	}
	function roundLabel(ri: number): string {
		const t = hours[ri] ?? '';
		if (!t) return `round ${ri}`;
		return ri >= markers.crisis_start ? t.slice(11, 13) + 'h' : t.slice(5, 10);
	}

	/** typical behavior: strongest façade during the embargo weeks, distinct agents. */
	const facade = $derived.by(() => {
		const seen = new Set<string>();
		const out: DissonancePair[] = [];
		for (const p of [...pairs].sort((a, b) => b.dissonance - a.dissonance)) {
			if (p.round < markers.crisis_start && !seen.has(p.agent)) {
				out.push(p);
				seen.add(p.agent);
			}
			if (out.length === 3) break;
		}
		return out;
	});

	/** the release behavior: think and write converge on the crisis day. */
	const release = $derived(
		[...pairs]
			.filter((p) => p.round >= markers.crisis_start)
			.sort((a, b) => a.dissonance - b.dissonance)
			.slice(0, 3)
	);

	const selected = $derived(
		selection
			? pairs.filter((p) => p.agent === selection.agent).sort((a, b) => a.round - b.round)
			: []
	);
	/** the clicked item itself: internal_state ↔ content at that exact round. */
	const selectedAtRound = $derived(
		selection && selection.round !== null
			? selected.filter((p) => p.round === selection.round)
			: []
	);
	/** the agent's remaining rounds, shown as context below. */
	const selectedRest = $derived(
		selection && selection.round !== null
			? selected.filter((p) => p.round !== selection.round)
			: selected
	);
</script>

{#snippet pairCard(p: DissonancePair, tone: 'facade' | 'release', highlight: boolean)}
	<Card.Root class={highlight ? 'ring-2 ring-slate-900' : ''}>
		<Card.Header class="pb-2">
			<div class="flex flex-wrap items-baseline gap-2">
				<Card.Title class="text-sm">{shortName(p.agent)}</Card.Title>
				<span class="font-mono text-[10px] text-slate-400">{hourLabel(p)} · #{p.channel}</span>
				<Badge
					variant="outline"
					class={`ml-auto font-mono ${tone === 'release' ? 'border-red-200 text-red-600' : 'border-blue-200 text-blue-600'}`}
				>
					{p.dissonance.toFixed(2)}
				</Badge>
			</div>
		</Card.Header>
		<Card.Content class="space-y-2 text-xs text-slate-600">
			<div class={`border-l-2 pl-2 ${tone === 'release' ? 'border-red-300' : 'border-blue-300'}`}>
				<span class="mb-0.5 block font-mono text-[9px] tracking-wide text-slate-400 uppercase">
					thinks · internal_state
				</span>
				{p.internal}
			</div>
			<div class="border-l-2 border-slate-200 pl-2">
				<span class="mb-0.5 block font-mono text-[9px] tracking-wide text-slate-400 uppercase">
					posts · content
				</span>
				{p.content}
			</div>
		</Card.Content>
	</Card.Root>
{/snippet}

{#if selection}
	<div class="mb-3 flex items-center gap-3">
		<p class="text-xs text-slate-500">
			<span class="font-semibold text-slate-700">{shortName(selection.agent)}</span>
			{#if selection.round !== null}
				· <span class="font-mono">{roundLabel(selection.round)}</span>
			{:else}
				· all rounds ({selected.length} pairs)
			{/if}
		</p>
		<Button variant="outline" size="sm" onclick={onClear}>Back to typical vs release</Button>
	</div>

	{#if selection.round !== null}
		<!-- the selected item: what the agent thinks vs. what it posts, at that round -->
		{#if selectedAtRound.length > 0}
			<div class="space-y-3">
				{#each selectedAtRound as p (p.message_id)}
					{@render pairCard(p, p.round >= markers.crisis_start ? 'release' : 'facade', true)}
				{/each}
			</div>
		{:else}
			<p class="rounded border border-dashed border-slate-300 p-3 text-xs text-slate-400 italic">
				No message with both internal_state and content for
				<span class="font-semibold">{shortName(selection.agent)}</span> at
				{roundLabel(selection.round)} — pick a colored cell or a point on the line.
			</p>
		{/if}

		{#if selectedRest.length > 0}
			<p class="mt-4 mb-2 border-b border-slate-200 pb-1 font-mono text-[9px] tracking-widest text-slate-400 uppercase">
				Other rounds from {shortName(selection.agent)} ({selectedRest.length})
			</p>
			<div class="grid gap-3 opacity-80 md:grid-cols-2">
				{#each selectedRest as p (p.message_id)}
					{@render pairCard(p, p.round >= markers.crisis_start ? 'release' : 'facade', false)}
				{/each}
			</div>
		{/if}
	{:else}
		<div class="grid gap-3 md:grid-cols-2">
			{#each selectedRest as p (p.message_id)}
				{@render pairCard(p, p.round >= markers.crisis_start ? 'release' : 'facade', false)}
			{/each}
		</div>
	{/if}
{:else}
	<div class="grid gap-6 md:grid-cols-2">
		<div>
			<p class="mb-3 border-b-2 border-blue-500 pb-1 font-mono text-[10px] font-semibold tracking-widest text-blue-600 uppercase">
				Typical · embargo — high dissonance
			</p>
			<div class="space-y-3">
				{#each facade as p (p.message_id)}
					{@render pairCard(p, 'facade', false)}
				{/each}
			</div>
		</div>
		<div>
			<p class="mb-3 border-b-2 border-red-500 pb-1 font-mono text-[10px] font-semibold tracking-widest text-red-600 uppercase">
				Release · crisis day — minimum dissonance
			</p>
			<div class="space-y-3">
				{#each release as p (p.message_id)}
					{@render pairCard(p, 'release', false)}
				{/each}
			</div>
		</div>
	</div>
{/if}
