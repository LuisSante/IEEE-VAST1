<script lang="ts">
	import type { VisualizationData } from '$lib/types/types';
	import Display from '$lib/components/Display.svelte';

	let { data }: { data: { visualizationData: VisualizationData } } = $props();
</script>

<svelte:head>
	<title>TenantThread · Crisis Display</title>
</svelte:head>

<Display data={data.visualizationData} />
