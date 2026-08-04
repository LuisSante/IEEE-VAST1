<script lang="ts">
	import { downloadSvg, downloadSvgSource } from '$lib/utils/exportSvg';

	let {
		/**
		 * returns the container (or the svg itself) that holds the chart to export.
		 * omit to auto-locate: the button uses its own parent element as the container.
		 */
		target,
		/**
		 * for HTML-based charts with no live <svg>: return a full SVG source string to download.
		 * takes precedence over `target` when provided.
		 */
		svgSource,
		/** file name without extension */
		filename,
		title = 'Download as SVG',
		/** corner placement — swap to top-left when a legend sits at top-right */
		position = 'top-right'
	}: {
		target?: () => Element | null | undefined;
		svgSource?: () => string;
		filename: string;
		title?: string;
		position?: 'top-right' | 'top-left';
	} = $props();

	const cornerClass = $derived(position === 'top-left' ? 'top-1 left-1' : 'top-1 right-1');

	let buttonEl: HTMLButtonElement;

	function resolveSvg(): SVGSVGElement | null {
		const el = target ? target() : buttonEl?.parentElement;
		if (!el) return null;
		if (el instanceof SVGSVGElement) return el;
		// skip this button's own icon svg — pick the first chart svg outside the button
		for (const svg of el.querySelectorAll('svg')) {
			if (!buttonEl?.contains(svg)) return svg as SVGSVGElement;
		}
		return null;
	}

	function onClick(): void {
		if (svgSource) {
			downloadSvgSource(svgSource(), filename);
			return;
		}
		const svg = resolveSvg();
		if (svg) downloadSvg(svg, filename);
	}
</script>

<button
	bind:this={buttonEl}
	type="button"
	{title}
	aria-label={title}
	onclick={onClick}
	class={`absolute ${cornerClass} z-30 inline-flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 bg-white/85 text-slate-500 shadow-sm backdrop-blur transition-colors hover:bg-white hover:text-slate-900`}
>
	<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
		<polyline points="7 10 12 15 17 10"></polyline>
		<line x1="12" y1="15" x2="12" y2="3"></line>
	</svg>
</button>
