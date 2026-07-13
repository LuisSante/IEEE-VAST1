<script lang="ts">
	import type {
		AgentRoundSelection,
		Question2Markers,
		VisualizationDissonance
	} from '$lib/types/types';
	import { buildTrajectory } from '$lib/viz/dissonanceTrajectory';

	let {
		dissonance,
		hours,
		markers,
		focusAgent = 'legal_agent',
		selection = null,
		onSelectPoint,
		onSelectAgent
	}: {
		dissonance: VisualizationDissonance;
		hours: string[];
		markers: Question2Markers;
		/** highlighted agent; drive it from the linked selection to refocus on click. */
		focusAgent?: string;
		selection?: AgentRoundSelection | null;
		onSelectPoint: (agent: string, round: number) => void;
		/** agent-only filter (legend chip / line click). */
		onSelectAgent?: (agent: string) => void;
	} = $props();

	let w = $state(0);
	let h = $state(0);
	let hovered = $state<string | null>(null);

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
	function lineStroke(agent: string): string {
		if (agent === focusAgent) return '#3b82f6';
		return hovered === agent ? '#64748b' : '#cbd5e1';
	}
	function onKey(event: KeyboardEvent, agent: string, round: number): void {
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			onSelectPoint(agent, round);
		}
	}
</script>

<div class="flex h-full min-h-0 flex-col px-1">
	<!-- agent chips: click to focus the line and filter the evidence -->
	<div class="flex flex-wrap items-center gap-1 px-1 pb-1 text-[10px]">
		{#each dissonance.agents as agent (agent)}
			<button
				class="rounded-full border px-2 py-0.5 transition-colors {agent === focusAgent
					? 'border-blue-600 bg-blue-600 font-semibold text-white'
					: 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-400'}"
				onmouseenter={() => (hovered = agent)}
				onmouseleave={() => (hovered = null)}
				onclick={() => onSelectAgent?.(agent)}
			>
				{shortName(agent)}
			</button>
		{/each}
		<span class="ml-auto inline-flex items-center gap-1 text-slate-500">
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

				<!-- axis titles -->
				<text
					transform="rotate(-90)"
					x={-traj.innerHeight / 2}
					y="-46"
					text-anchor="middle"
					font-size="9"
					font-weight="600"
					letter-spacing="0.05em"
					fill="#94a3b8"
				>
					DISSONANCE (1 − COS)
				</text>
				<text
					x={traj.innerWidth / 2}
					y={traj.innerHeight + 30}
					text-anchor="middle"
					font-size="9"
					font-weight="600"
					letter-spacing="0.05em"
					fill="#94a3b8"
				>
					ROUND (DAY · CRISIS-DAY HOUR)
				</text>

				<!-- crisis-day divider + release marker -->
				<line
					x1={traj.x(markers.crisis_start) - (traj.colWidth + 1) / 2}
					y1="0"
					x2={traj.x(markers.crisis_start) - (traj.colWidth + 1) / 2}
					y2={traj.innerHeight}
					stroke="#cbd5e1"
					stroke-dasharray="2 3"
				></line>
				<text x={traj.x(markers.crisis_start)} y="-8" font-size="8" fill="#94a3b8">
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

				<!-- context lines first, focus on top; wide invisible strokes for clicking -->
				{#each traj.lines.filter((l) => l.agent !== focusAgent) as l (l.agent)}
					<path d={l.path} fill="none" stroke={lineStroke(l.agent)} stroke-width="1.4"></path>
				{/each}
				{#if focusLine}
					<path d={focusLine.path} fill="none" stroke="#3b82f6" stroke-width="2.4"></path>
					{#if focusEnd}
						<text
							x={traj.x(focusEnd.round)}
							y={traj.y(focusEnd.value) - 8}
							text-anchor="end"
							font-size="9"
							font-weight="600"
							fill="#3b82f6"
						>
							{shortName(focusAgent)}
						</text>
					{/if}
				{/if}
				{#each traj.lines as l (l.agent)}
					<path
						d={l.path}
						fill="none"
						stroke="transparent"
						stroke-width="10"
						class="cursor-pointer"
						aria-hidden="true"
						onmouseenter={() => (hovered = l.agent)}
						onmouseleave={() => (hovered = null)}
						onclick={() => onSelectAgent?.(l.agent)}
					>
						<title>{shortName(l.agent)}</title>
					</path>
				{/each}

				<!-- points (click → filter evidence to that agent + round) -->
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
