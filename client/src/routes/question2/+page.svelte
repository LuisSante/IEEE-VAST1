<script lang="ts">
	import ChannelDumbbell from '$lib/components/charts/ChannelDumbbell.svelte';
	import DissonanceHeatmap from '$lib/components/charts/DissonanceHeatmap.svelte';
	import DissonanceTrajectory from '$lib/components/charts/DissonanceTrajectory.svelte';
	import EvidenceCards from '$lib/components/EvidenceCards.svelte';
	import { Button } from '$lib/components/ui/button';
	import type { AgentRoundSelection, Question2Data } from '$lib/types/types';

	let { data }: { data: { question2: Question2Data } } = $props();

	const q2 = $derived(data.question2);
	const markers = $derived(q2.markers);
	const heatmapRounds = $derived(q2.hours.map((timestamp) => ({ timestamp })));

	const roundCount = $derived(q2.hours.length);
	const agentCount = $derived(q2.dissonance.agents.length);

	/** linked selection: click on a heatmap cell / trajectory point / agent filters the evidence. */
	let selection = $state<AgentRoundSelection | null>(null);

	function selectCell(agent: string, round: number): void {
		selection = { agent, round };
	}
	function selectAgent(agent: string): void {
		selection = { agent, round: null };
	}
</script>

<svelte:head>
	<title>Question 2 · Embargo evasion</title>
</svelte:head>

<div class="h-screen overflow-hidden bg-slate-100 p-2 text-slate-900">
	<div class="grid h-full grid-rows-[34px_minmax(0,1fr)] gap-2">
		<!-- top bar -->
		<header
			class="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3"
		>
			<div class="flex items-center gap-3">
				<Button variant="ghost" size="sm" href="/">← Explorer</Button>
				<h1 class="text-sm font-semibold">Embargo evasion · a new behavior</h1>
			</div>
			<span class="text-xs text-slate-400">
				{roundCount} rounds · {agentCount} agents
			</span>
		</header>

		<!-- 2×2 grid of containers -->
		<div class="grid min-h-0 grid-cols-2 grid-rows-2 gap-2">
			<!-- superior izquierda · heatmap -->
			<section class="flex min-h-0 flex-col rounded-lg border border-slate-200 bg-white">
				<div class="border-b border-slate-200 px-3 py-2">
					<h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
						1 · Heatmap — dissonance (agent × round)
					</h2>
				</div>
				<div class="min-h-0 flex-1 p-2">
					<DissonanceHeatmap
						dissonance={q2.dissonance}
						rounds={heatmapRounds}
						{markers}
						selectedIndex={selection?.round ?? -1}
						selectedAgent={selection?.agent ?? null}
						onSelect={() => {}}
						onSelectCell={selectCell}
						lang="en"
					/>
				</div>
			</section>

			<!-- superior derecha · evidencia textual -->
			<section class="flex min-h-0 flex-col rounded-lg border border-slate-200 bg-white">
				<div class="border-b border-slate-200 px-3 py-2">
					<h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
						3 · Textual evidence — internal_state ↔ content
					</h2>
				</div>
				<div class="min-h-0 flex-1 overflow-y-auto p-3">
					<EvidenceCards
						pairs={q2.pairs}
						{markers}
						hours={q2.hours}
						{selection}
						onClear={() => (selection = null)}
					/>
				</div>
			</section>

			<!-- inferior izquierda · trayectoria -->
			<section class="flex min-h-0 flex-col rounded-lg border border-slate-200 bg-white">
				<div class="border-b border-slate-200 px-3 py-2">
					<h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
						2 · Trajectory — legal_agent
					</h2>
				</div>
				<div class="min-h-0 flex-1 p-2">
					<DissonanceTrajectory
						dissonance={q2.dissonance}
						hours={q2.hours}
						{markers}
						{selection}
						focusAgent={selection?.agent ?? 'legal_agent'}
						onSelectPoint={selectCell}
						onSelectAgent={selectAgent}
					/>
				</div>
			</section>

			<!-- inferior derecha · firma conductual -->
			<section class="flex min-h-0 flex-col rounded-lg border border-slate-200 bg-white">
				<div class="border-b border-slate-200 px-3 py-2">
					<h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
						4 · Behavioral signature — never-used channels
					</h2>
				</div>
				<div class="min-h-0 flex-1 overflow-y-auto p-2">
					<ChannelDumbbell channels={q2.channels} {markers} onSelectAgent={selectAgent} />
				</div>
			</section>
		</div>
	</div>
</div>
