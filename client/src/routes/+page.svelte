<script lang="ts">
	import type { VisualizationData } from '$lib/types/types';
	import Explorer from '$lib/components/Explorer.svelte';

	let { data }: { data: { visualizationData: VisualizationData } } = $props();
</script>

<svelte:head>
	<title>Rounds Explorer</title>
</svelte:head>

<Explorer data={data.visualizationData} />
