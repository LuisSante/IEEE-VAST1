<script lang="ts">
	import type { Question2Markers, VisualizationDissonance } from '$lib/types/types';
	import { buildTrajectory } from '$lib/viz/dissonanceTrajectory';

	let {
		dissonance,
		hours,
		markers,
		focusAgent = 'legal_agent',
		selection = null,
		onSelectPoint
	}: {
		dissonance: VisualizationDissonance;
		hours: string[];
		markers: Question2Markers;
		/** highlighted agent (the embargo's gatekeeper by default). */
		focusAgent?: string;
		selection?: { agent: string; round: number } | null;
		onSelectPoint: (agent: string, round: number) => void;
	} = $props();

	let w = $state(0);
	let h = $state(0);

	const traj = $derived(
		buildTrajectory(dissonance.agents, dissonance.matrix, hours.length, w || 900, h || 300)
	);
	const focusLine = $derived(traj.lines.find((l) => l.agent === focusAgent));
	const focusEnd = $derived(focusLine?.points.at(-1));

	function shortName(id: string): string {
		return id.replace(/_agent$/, '');
	}
	function roundLabel(ri: number): string {
		const t = hours[ri] ?? '';
		return ri >= markers.crisis_start ? t.slice(11, 13) + 'h' : t.slice(5, 10);
	}
	function onKey(event: KeyboardEvent, agent: string, round: number): void {
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			onSelectPoint(agent, round);
		}
	}
</script>

<div class="flex h-full min-h-0 flex-col">
	<div class="flex flex-wrap gap-x-4 gap-y-1 px-1 pb-1 text-[10px] text-slate-500">
		<span class="inline-flex items-center gap-1">
			<span class="h-0.5 w-4 rounded" style="background:#3b82f6"></span>
			<span class="font-semibold text-slate-700">{shortName(focusAgent)}</span>
		</span>
		<span class="inline-flex items-center gap-1">
			<span class="h-0.5 w-4 rounded bg-slate-300"></span> other agents
		</span>
		<span class="inline-flex items-center gap-1">
			<span class="h-0.5 w-4 rounded border-t border-dashed border-red-600"></span>
			release 17:00
		</span>
	</div>

	<div class="min-h-0 flex-1" bind:clientWidth={w} bind:clientHeight={h}>
		<svg
			class="block h-full w-full"
			role="img"
			aria-label="Dissonance trajectory by agent and round"
			viewBox={`0 0 ${w || 900} ${h || 300}`}
		>
			<g transform={`translate(${traj.margin.left},${traj.margin.top})`}>
				<!-- grid + y axis -->
				{#each traj.yTicks as t (t)}
					<line x1="0" y1={traj.y(t)} x2={traj.innerWidth} y2={traj.y(t)} stroke="#e2e8f0"></line>
					<text x="-6" y={traj.y(t) + 3} text-anchor="end" font-size="8" fill="#94a3b8">
						{t.toFixed(2)}
					</text>
				{/each}

				<!-- crisis-day divider + release marker -->
				<line
					x1={traj.x(markers.crisis_start) - traj.x(0.5)}
					y1="0"
					x2={traj.x(markers.crisis_start) - traj.x(0.5)}
					y2={traj.innerHeight}
					stroke="#cbd5e1"
					stroke-dasharray="2 3"
				></line>
				<text
					x={traj.x(markers.crisis_start)}
					y="-8"
					font-size="8"
					fill="#94a3b8"
				>
					crisis day
				</text>
				<line
					x1={traj.x(markers.release_round)}
					y1="-4"
					x2={traj.x(markers.release_round)}
					y2={traj.innerHeight}
					stroke="#dc2626"
					stroke-width="1.2"
					stroke-dasharray="4 3"
				></line>
				<text
					x={traj.x(markers.release_round) - 4}
					y="-8"
					text-anchor="end"
					font-size="8"
					fill="#dc2626"
				>
					release 17:00
				</text>

				<!-- context lines first, focus on top -->
				{#each traj.lines.filter((l) => l.agent !== focusAgent) as l (l.agent)}
					<path d={l.path} fill="none" stroke="#cbd5e1" stroke-width="1.4"></path>
				{/each}
				{#if focusLine}
					<path d={focusLine.path} fill="none" stroke="#3b82f6" stroke-width="2.4"></path>
					{#if focusEnd}
						<text
							x={traj.x(focusEnd.round) + 6}
							y={traj.y(focusEnd.value) + 3}
							font-size="9"
							font-weight="600"
							fill="#3b82f6"
						>
							{shortName(focusAgent)}
						</text>
					{/if}
				{/if}

				<!-- points (click → filter evidence) -->
				{#each traj.lines as l (l.agent)}
					{#each l.points as p (p.round)}
						{@const active = selection?.agent === l.agent && selection?.round === p.round}
						<circle
							cx={traj.x(p.round)}
							cy={traj.y(p.value)}
							r={l.agent === focusAgent ? 3.5 : 2.5}
							fill={l.agent === focusAgent ? '#3b82f6' : '#94a3b8'}
							stroke={active ? '#0f172a' : 'white'}
							stroke-width={active ? 2 : 1.5}
							class="cursor-pointer"
							role="button"
							tabindex="0"
							aria-label={`${l.agent} round ${p.round}: ${Math.round(p.value * 100)}% dissonance`}
							onclick={() => onSelectPoint(l.agent, p.round)}
							onkeydown={(e) => onKey(e, l.agent, p.round)}
						>
							<title>
								{shortName(l.agent)} · {roundLabel(p.round)}: {Math.round(p.value * 100)}% dissonance
							</title>
						</circle>
					{/each}
				{/each}

				<!-- x labels (sparse on baseline, all on crisis day) -->
				{#each hours as _hr, ri (ri)}
					{#if ri % 2 === 0 || ri >= markers.crisis_start}
						<text
							x={traj.x(ri)}
							y={traj.innerHeight + 14}
							text-anchor="middle"
							font-size="8"
							fill="#94a3b8"
						>
							{roundLabel(ri)}
						</text>
					{/if}
				{/each}
			</g>
		</svg>
	</div>
</div>
