<script lang="ts">
	import { scaleBand } from 'd3-scale';
	import type { VisualizationData, VisualizationLexiconRound } from '$lib/types/types';

	let {
		data,
		selectedIndex,
		onSelect
	}: {
		data: VisualizationData;
		selectedIndex: number;
		onSelect: (index: number) => void;
	} = $props();

	const NORMAL = '#2563eb'; // blue up = ordinary language (1 − share)
	const CRISIS = '#0f172a'; // black down = crisis language (SCALE · share)
	const MARGIN = { top: 16, right: 12, bottom: 22, left: 30 };
	const SCALE_MAX = 10; // slider max — also fixes the down-axis so the slider visibly grows bars

	let scaleValue = $state(5); // the SCALE the user experiments with
	let cw = $state(0);
	let ch = $state(0);

	const rows = $derived<VisualizationLexiconRound[]>(data.lexicon ?? []);
	const width = $derived(Math.max(cw, 480));
	const height = $derived(Math.max(ch, 240));

	const ELENA = '2046-05-29T09:00:00';
	const BREACH = '2046-06-05T17:00:00';
	const markers = $derived(
		[
			{ hour: ELENA, label: '@Elena', kind: 'signal' as const },
			{ hour: BREACH, label: 'breach 17:25', kind: 'breach' as const }
		]
			.map((m) => ({ ...m, index: rows.findIndex((r) => r.timestamp === m.hour) }))
			.filter((m) => m.index >= 0)
	);

	const scales = $derived.by(() => {
		const iw = Math.max(0, width - MARGIN.left - MARGIN.right);
		const ih = Math.max(0, height - MARGIN.top - MARGIN.bottom);
		const zero = ih * 0.4; // more room below for the crisis half
		const upH = zero;
		const downH = ih - zero;
		const x = scaleBand<number>()
			.domain(rows.map((r) => r.index))
			.range([0, iw])
			.padding(0.22);
		const maxShare = Math.max(0.001, ...rows.map((r) => r.share));
		// down axis fixed to the SCALE_MAX reference so raising the slider fills it
		const downMax = SCALE_MAX * maxShare;
		return { x, iw, ih, zero, upH, downH, downMax };
	});

	function label(r: VisualizationLexiconRound): string {
		return r.timestamp.startsWith('2046-06-05')
			? r.timestamp.slice(11, 13) + 'h'
			: r.timestamp.slice(5, 10);
	}
	function onKey(e: KeyboardEvent, i: number) {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			onSelect(i);
		}
	}
</script>

<div class="flex h-full min-h-0 flex-col">
	<div class="flex items-center justify-between gap-4 px-1 pb-1 text-[11px] text-slate-500">
		<div class="flex items-center gap-4">
			<span class="inline-flex items-center gap-1">
				<span class="h-2 w-2 rounded-sm" style="background:{NORMAL}"></span>
				normal ↑ (1 − share)
			</span>
			<span class="inline-flex items-center gap-1">
				<span class="h-2 w-2 rounded-sm" style="background:{CRISIS}"></span>
				crisis ↓ (SCALE · share)
			</span>
		</div>
		<label class="flex items-center gap-1.5">
			<span class="font-medium">SCALE</span>
			<input type="range" min="1" max={SCALE_MAX} step="0.5" bind:value={scaleValue} class="w-28" />
			<span class="w-6 tabular-nums">{scaleValue}</span>
		</label>
	</div>

	<div class="min-h-0 flex-1" bind:clientWidth={cw} bind:clientHeight={ch}>
		{#if rows.length === 0}
			<div class="flex h-full items-center justify-center text-xs text-slate-400">
				No lexicon data — is the NMF topic model available?
			</div>
		{:else}
			<svg
				class="block h-full w-full"
				role="img"
				aria-label="Crisis lexicon intensity per round: normal language up, crisis vocabulary down"
				viewBox={`0 0 ${width} ${height}`}
			>
				<g transform={`translate(${MARGIN.left},${MARGIN.top})`}>
					<!-- crisis-day shade -->
					{#each rows.filter((r) => r.timestamp.startsWith('2046-06-05')) as r (r.index)}
						<rect x={scales.x(r.index)} y="0" width={scales.x.bandwidth()} height={scales.ih}
							fill="#dc2626" opacity="0.05"></rect>
					{/each}

					<!-- zero baseline -->
					<line x1="0" y1={scales.zero} x2={scales.iw} y2={scales.zero} stroke="#94a3b8"
						stroke-width="1"></line>

					<!-- diverging bars -->
					{#each rows as r (r.index)}
						{@const bx = scales.x(r.index) ?? 0}
						{@const bw = scales.x.bandwidth()}
						{@const up = (1 - r.share) * scales.upH}
						{@const down = Math.min(1, (scaleValue * r.share) / scales.downMax) * scales.downH}
						<g class="cursor-pointer" role="button" tabindex="0"
							aria-label={`round ${r.index}, share ${r.share}`}
							onclick={() => onSelect(r.index)} onkeydown={(e) => onKey(e, r.index)}>
							{#if selectedIndex === r.index}
								<rect x={bx - 2} y="-2" width={bw + 4} height={scales.ih + 4} fill="none"
									stroke="#0f172a" stroke-width="1.5" rx="2"></rect>
							{/if}
							<rect x={bx} y={scales.zero - up} width={bw} height={up} fill={NORMAL} rx="1"></rect>
							<rect x={bx} y={scales.zero} width={bw} height={down} fill={CRISIS} rx="1"></rect>
							<title>round {r.index} · {r.timestamp}
								share {r.share} · crisis score {(scaleValue * r.share).toFixed(2)}</title>
						</g>
					{/each}

					<!-- markers -->
					{#each markers as m (m.label)}
						{@const mx = (scales.x(m.index) ?? 0) + scales.x.bandwidth() / 2}
						<line x1={mx} y1="-6" x2={mx} y2={scales.ih}
							stroke={m.kind === 'breach' ? '#dc2626' : '#94a3b8'} stroke-width="1"
							stroke-dasharray="2 2" opacity="0.7"></line>
						<text x={mx} y="-8" text-anchor="middle" font-size="8.5"
							fill={m.kind === 'breach' ? '#dc2626' : '#64748b'} font-weight="500">{m.label}</text>
					{/each}

					<!-- x labels -->
					{#each rows as r (r.index)}
						{#if !r.timestamp.startsWith('2046-06-05') || r.index % 2 === 0}
							<text x={(scales.x(r.index) ?? 0) + scales.x.bandwidth() / 2} y={scales.ih + 14}
								text-anchor="middle" font-size="8.5" fill="#94a3b8">{label(r)}</text>
						{/if}
					{/each}
				</g>
			</svg>
		{/if}
	</div>
</div>
