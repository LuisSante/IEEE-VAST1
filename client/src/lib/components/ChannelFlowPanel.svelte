<script lang="ts">
	import type { VisualizationRound } from '$lib/types/types';
	import { CHANNEL_ORDER, isPublicChannel } from '$lib/constants';

	let {
		round,
		selectedChannel = null
	}: { round: VisualizationRound; selectedChannel?: string | null } = $props();

	const COLOR_INTERNAL = '#94a3b8';
	const COLOR_PUBLIC = '#f59e0b';
	const COLOR_ANON = '#dc2626';

	const counts = $derived.by<Record<string, number>>(() => {
		const c: Record<string, number> = {};
		for (const message of round.messages) {
			const channel = message.channel || 'unknown';
			c[channel] = (c[channel] || 0) + 1;
		}
		return c;
	});

	const internalTotal = $derived(
		Object.entries(counts)
			.filter(([ch]) => !isPublicChannel(ch))
			.reduce((sum, [, n]) => sum + n, 0)
	);
	const anonTotal = $derived(counts['anonymous_post'] || 0);
	const publicTotal = $derived(
		Object.entries(counts)
			.filter(([ch]) => isPublicChannel(ch) && ch !== 'anonymous_post')
			.reduce((sum, [, n]) => sum + n, 0)
	);
	const total = $derived(internalTotal + publicTotal + anonTotal);
	const maxCount = $derived(Math.max(1, ...CHANNEL_ORDER.map((ch) => counts[ch] || 0)));
	const pctPublic = $derived(total === 0 ? 0 : Math.round(((publicTotal + anonTotal) / total) * 100));

	function pct(n: number): number {
		return total === 0 ? 0 : (n / total) * 100;
	}
	function channelColor(ch: string): string {
		if (ch === 'anonymous_post') return COLOR_ANON;
		if (isPublicChannel(ch)) return COLOR_PUBLIC;
		return COLOR_INTERNAL;
	}
</script>

<div class="flex h-full min-h-0 flex-col gap-2">
	<!-- proportion bar: internal vs FleX vs anonymous -->
	<div>
		<div class="mb-1 flex items-center justify-between text-[11px] text-slate-500">
			<span>internal → FleX</span>
			<span class:text-red-600={pctPublic > 20} class:font-semibold={pctPublic > 20}
				>{pctPublic}% public</span
			>
		</div>
		<div class="flex h-3 w-full overflow-hidden rounded" style="background:#f1f5f9">
			{#if internalTotal > 0}
				<div style="width:{pct(internalTotal)}%;background:{COLOR_INTERNAL}"></div>
			{/if}
			{#if publicTotal > 0}
				<div style="width:{pct(publicTotal)}%;background:{COLOR_PUBLIC}"></div>
			{/if}
			{#if anonTotal > 0}
				<div style="width:{pct(anonTotal)}%;background:{COLOR_ANON}"></div>
			{/if}
		</div>
	</div>

	<!-- per-channel breakdown -->
	<div class="min-h-0 flex-1 space-y-1 overflow-auto">
		{#each CHANNEL_ORDER as channel (channel)}
			{@const n = counts[channel] || 0}
			<div
				class="flex items-center gap-2 rounded px-1 text-[11px]"
				class:bg-slate-100={selectedChannel === channel}
			>
				<span
					class="w-24 shrink-0 truncate font-mono text-slate-600"
					class:font-semibold={selectedChannel === channel}
					class:text-slate-900={selectedChannel === channel}>{channel}</span
				>
				<div class="h-2.5 flex-1 rounded-sm" style="background:#f1f5f9">
					<div
						class="h-full rounded-sm"
						style="width:{(n / maxCount) * 100}%;background:{channelColor(channel)};opacity:{n === 0
							? 0
							: 1}"
					></div>
				</div>
				<span class="w-5 shrink-0 text-right tabular-nums text-slate-400">{n}</span>
			</div>
		{/each}
	</div>
</div>
