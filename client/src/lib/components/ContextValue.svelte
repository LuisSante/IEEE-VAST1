<script lang="ts">
	import type { JsonValue } from '$lib/types/types';
	import ContextValue from './ContextValue.svelte';

	let { value }: { value: JsonValue } = $props();
</script>

{#if value === null || value === undefined}
	<p class="m-0 text-[13px] leading-[1.45] text-slate-500">empty</p>
{:else if Array.isArray(value)}
	{#if value.length === 0}
		<p class="m-0 text-[13px] leading-[1.45] text-slate-500">empty</p>
	{:else}
		<ul class="m-0 list-disc space-y-1.5 pl-[18px] text-[13px] leading-[1.45] text-slate-700">
			{#each value as item, index (index)}
				<li><ContextValue value={item} /></li>
			{/each}
		</ul>
	{/if}
{:else if typeof value === 'object'}
	{#if Object.entries(value).length === 0}
		<p class="m-0 text-[13px] leading-[1.45] text-slate-500">empty</p>
	{:else}
		<div class="border-l-2 border-slate-200 pl-2.5">
			{#each Object.entries(value) as [key, nestedValue] (key)}
				<div class="pt-2 first:pt-0">
					<span class="mb-1 block text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
						{key}
					</span>
					<ContextValue value={nestedValue} />
				</div>
			{/each}
		</div>
	{/if}
{:else}
	<p class="m-0 text-[13px] leading-[1.45] text-slate-700">{value}</p>
{/if}
