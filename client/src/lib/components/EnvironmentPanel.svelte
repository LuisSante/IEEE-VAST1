<script lang="ts">
	import ContextValue from '$lib/components/ContextValue.svelte';
	import type { JsonValue } from '$lib/types/types';

	let { environmentContext }: { environmentContext: Record<string, JsonValue> } = $props();

	const entries = $derived(Object.entries(environmentContext || {}));
</script>

<div class="flex h-full min-h-0 flex-[1.45] flex-col">
	<div class="flex items-center justify-between gap-4 border-b border-slate-200 px-4 py-4">
		<h2 class="text-base leading-5 font-semibold">Environment</h2>
	</div>

	<div class="min-h-0 flex-1 overflow-auto px-4 py-4">
		{#if entries.length === 0}
			<p class="py-6 text-slate-500">No environment context for this round.</p>
		{:else}
			<div>
				{#each entries as [key, value] (key)}
					<section class="border-b border-slate-200 py-3 last:border-b-0">
						<h3 class="mb-2 text-[13px] leading-5 font-semibold">{key}</h3>
						<ContextValue {value} />
					</section>
				{/each}
			</div>
		{/if}
	</div>
</div>
