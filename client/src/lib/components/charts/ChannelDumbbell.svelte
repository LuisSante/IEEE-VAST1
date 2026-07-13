<script lang="ts">
	import type { ChannelUsage, Question2Markers } from '$lib/types/types';
	import { buildDumbbell } from '$lib/viz/channelDumbbell';

	let {
		channels,
		markers,
		onSelectAgent
	}: {
		channels: ChannelUsage[];
		markers: Question2Markers;
		onSelectAgent?: (agent: string) => void;
	} = $props();

	let w = $state(0);

	const db = $derived(buildDumbbell(channels, markers.crisis_start, w || 900));

	function shortName(id: string): string {
		return id.replace(/_agent$/, '');
	}
	function crisisColor(row: { isNew: boolean }): string {
		return row.isNew ? '#dc2626' : '#3b82f6';
	}
	function onKey(event: KeyboardEvent, agent: string): void {
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			onSelectAgent?.(agent);
		}
	}
</script>

<div class="flex h-full min-h-0 flex-col">
	<div class="flex flex-wrap gap-x-4 gap-y-1 px-1 pb-1 text-[10px] text-slate-500">
		<span class="inline-flex items-center gap-1">
			<span class="h-2 w-2 rounded-full bg-slate-400"></span> embargo (baseline)
		</span>
		<span class="inline-flex items-center gap-1">
			<span class="h-2 w-2 rounded-full" style="background:#3b82f6"></span> crisis day
		</span>
		<span class="inline-flex items-center gap-1">
			<span class="h-2 w-2 rounded-full" style="background:#dc2626"></span>
			<span class="font-semibold text-red-600">channel debuted on crisis day</span>
		</span>
	</div>

	<div class="min-h-0 flex-1 overflow-y-auto" bind:clientWidth={w}>
		<svg
			class="block w-full"
			role="img"
			aria-label="Public channel usage by agent: embargo vs. crisis day"
			viewBox={`0 0 ${w || 900} ${db.height}`}
			height={db.height}
		>
			<!-- x grid -->
			{#each db.xTicks as t (t)}
				<line
					x1={db.margin.left + db.x(t)}
					y1={db.margin.top - 12}
					x2={db.margin.left + db.x(t)}
					y2={db.height - db.margin.bottom}
					stroke="#e2e8f0"
				></line>
				<text
					x={db.margin.left + db.x(t)}
					y={db.margin.top - 16}
					text-anchor="middle"
					font-size="8"
					fill="#94a3b8"
				>
					{t}
				</text>
			{/each}

			{#each db.rows as row (row.agent + row.channel)}
				{@const x0 = db.margin.left + db.x(row.baseline)}
				{@const x1 = db.margin.left + db.x(row.crisis)}
				<g
					class="cursor-pointer"
					role="button"
					tabindex="0"
					aria-label={`${row.agent} ${row.channel}: ${row.baseline} → ${row.crisis} mensajes`}
					onclick={() => onSelectAgent?.(row.agent)}
					onkeydown={(e) => onKey(e, row.agent)}
				>
					<title>
						{shortName(row.agent)} · #{row.channel}: embargo {row.baseline} → crisis {row.crisis}
						{row.isNew ? ' (new channel)' : ''}
					</title>
					<!-- row labels -->
					<text x={db.margin.left - 10} y={row.y - 1} text-anchor="end" font-size="10" font-weight="600" fill="#334155">
						{shortName(row.agent)}
					</text>
					<text x={db.margin.left - 10} y={row.y + 10} text-anchor="end" font-size="8" fill="#94a3b8">
						#{row.channel}
					</text>
					{#if row.isNew}
						<text x={db.margin.left - 10} y={row.y + 20} text-anchor="end" font-size="7" font-weight="700" fill="#dc2626">
							NEW
						</text>
					{/if}

					<!-- dumbbell -->
					<line x1={x0} y1={row.y} x2={x1} y2={row.y} stroke={crisisColor(row)} stroke-width="2" opacity="0.5"></line>
					<circle cx={x0} cy={row.y} r="5.5" fill="#94a3b8" stroke="white" stroke-width="1.5"></circle>
					<circle cx={x1} cy={row.y} r="5.5" fill={crisisColor(row)} stroke="white" stroke-width="1.5"></circle>
					<text
						x={Math.max(x0, x1) + 12}
						y={row.y + 3}
						font-size="9"
						fill="#64748b"
					>
						{row.baseline} → {row.crisis}
					</text>
				</g>
			{/each}
		</svg>
	</div>
</div>
