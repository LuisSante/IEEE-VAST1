<script lang="ts">
	import type { VisualizationData } from '$lib/types/types';
	import { buildCrisisTimeline, buildCrisisScales } from '$lib/viz/crisisTimeline';

	let {
		data,
		selectedIndex,
		onSelect
	}: {
		data: VisualizationData;
		selectedIndex: number;
		onSelect: (index: number) => void;
	} = $props();

	const COLOR_INTERNAL = '#cbd5e1';
	const COLOR_PUBLIC = '#f59e0b';
	const COLOR_ANON = '#dc2626';
	const HEIGHT = 118;

	let containerWidth = $state(0);

	const width = $derived(Math.max(containerWidth, 560));
	const timeline = $derived(buildCrisisTimeline(data));
	const scales = $derived(buildCrisisScales(timeline.bars, width, HEIGHT));

	function label(hour: string, breachDay: boolean): string {
		return breachDay ? `${hour.slice(11, 13)}h` : hour.slice(5, 10);
	}

	function onKey(event: KeyboardEvent, index: number): void {
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			onSelect(index);
		}
	}
</script>

<div class="flex h-full flex-col">
	<div class="flex items-center gap-4 px-1 pb-1 text-[11px] text-slate-500">
		<span class="inline-flex items-center gap-1"
			><span class="h-2 w-2 rounded-sm" style="background:{COLOR_INTERNAL}"></span>internal</span
		>
		<span class="inline-flex items-center gap-1"
			><span class="h-2 w-2 rounded-sm" style="background:{COLOR_PUBLIC}"></span>FleX público</span
		>
		<span class="inline-flex items-center gap-1"
			><span class="h-2 w-2 rounded-sm" style="background:{COLOR_ANON}"></span>anónimo (fuga)</span
		>
	</div>

	<div class="min-h-0 flex-1" bind:clientWidth={containerWidth}>
		<svg
			class="block h-full w-full"
			role="img"
			aria-label="Escalada de la crisis: mensajes por round divididos en internal, FleX público y anónimo"
			viewBox={`0 0 ${width} ${HEIGHT}`}
		>
			<g transform={`translate(${scales.margin.left},${scales.margin.top})`}>
				<!-- breach-day background shade -->
				{#each timeline.bars.filter((b) => b.breachDay) as bar (bar.index)}
					<rect
						x={scales.x(String(bar.index))}
						y="0"
						width={scales.x.bandwidth()}
						height={scales.innerHeight}
						fill="#dc2626"
						opacity="0.05"
					></rect>
				{/each}

				<!-- baseline -->
				<line
					x1="0"
					y1={scales.innerHeight}
					x2={scales.innerWidth}
					y2={scales.innerHeight}
					stroke="#cbd5e1"
					stroke-width="1"
				></line>

				<!-- stacked bars -->
				{#each timeline.bars as bar (bar.index)}
					{@const bx = scales.x(String(bar.index)) ?? 0}
					{@const bw = scales.x.bandwidth()}
					{@const yInternal = scales.y(bar.internal)}
					{@const yPublic = scales.y(bar.internal + bar.flexPublic)}
					{@const yAnon = scales.y(bar.total)}
					<g class="cursor-pointer" role="button" tabindex="0"
						aria-label={`Round ${bar.index}, ${bar.hour}`}
						onclick={() => onSelect(bar.index)}
						onkeydown={(e) => onKey(e, bar.index)}>
						<!-- selected highlight -->
						{#if selectedIndex === bar.index}
							<rect x={bx - 2} y="-2" width={bw + 4} height={scales.innerHeight + 4} fill="none"
								stroke="#0f172a" stroke-width="1.5" rx="2"></rect>
						{/if}
						<rect x={bx} y={yInternal} width={bw} height={scales.innerHeight - yInternal}
							fill={COLOR_INTERNAL}></rect>
						{#if bar.flexPublic > 0}
							<rect x={bx} y={yPublic} width={bw} height={yInternal - yPublic} fill={COLOR_PUBLIC}
							></rect>
						{/if}
						{#if bar.anonymous > 0}
							<rect x={bx} y={yAnon} width={bw} height={yPublic - yAnon} fill={COLOR_ANON}></rect>
						{/if}
						<title>{bar.hour} · {bar.total} msgs (FleX {bar.flexPublic + bar.anonymous}, anón {bar.anonymous})</title>
					</g>
				{/each}

				<!-- markers -->
				{#each timeline.markers as marker (marker.label)}
					{@const mx = (scales.x(String(marker.index)) ?? 0) + scales.x.bandwidth() / 2}
					<g>
						<line x1={mx} y1="-4" x2={mx} y2={scales.innerHeight}
							stroke={marker.kind === 'breach' ? COLOR_ANON : '#94a3b8'}
							stroke-width="1" stroke-dasharray="2 2" opacity={marker.kind === 'breach' ? 0.8 : 0.5}
						></line>
						{#if marker.kind === 'breach'}
							<text x={mx} y="-7" text-anchor="middle" font-size="9" fill={COLOR_ANON} font-weight="500"
								>{marker.label}</text
							>
						{/if}
						<title>{marker.label}</title>
					</g>
				{/each}

				<!-- x labels -->
				{#each timeline.bars as bar (bar.index)}
					{#if !bar.breachDay || bar.index % 2 === 0}
						<text x={(scales.x(String(bar.index)) ?? 0) + scales.x.bandwidth() / 2}
							y={scales.innerHeight + 14} text-anchor="middle" font-size="8.5" fill="#94a3b8">
							{label(bar.hour, bar.breachDay)}
						</text>
					{/if}
				{/each}
			</g>
		</svg>
	</div>
</div>
