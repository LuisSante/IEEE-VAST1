<script lang="ts">
	import ContextValue from '$lib/components/ContextValue.svelte';
	import type { JsonValue } from '$lib/types/types';

	let {
		environmentContext
	}: { environmentContext: Record<string, JsonValue> } = $props();

	const entries = $derived(Object.entries(environmentContext || {}));
</script>

<div class="h-full min-h-0 overflow-auto pr-1">
	{#if entries.length === 0}
		<p class="py-4 text-center text-xs text-slate-400">Sin contexto para este round.</p>
	{:else}
		{#each entries as [key, value] (key)}
			<section class="border-b border-slate-100 py-1.5 last:border-b-0">
				<h3 class="mb-0.5 text-[11px] font-semibold text-slate-700">{key}</h3>
				<ContextValue {value} />
			</section>
		{/each}
	{/if}
</div>
