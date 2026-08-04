const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK_NS = 'http://www.w3.org/1999/xlink';

/** Read the rendered pixel size of an <svg>, falling back to its viewBox. */
function resolveSize(svg: SVGSVGElement): { width: number; height: number } {
	const rect = svg.getBoundingClientRect();
	if (rect.width > 0 && rect.height > 0) {
		return { width: Math.round(rect.width), height: Math.round(rect.height) };
	}
	const vb = svg.viewBox?.baseVal;
	if (vb && vb.width > 0 && vb.height > 0) {
		return { width: Math.round(vb.width), height: Math.round(vb.height) };
	}
	return { width: 800, height: 600 };
}

/**
 * Serialize a live <svg> element into a standalone, downloadable SVG file.
 * The chart fills are inline attributes, so a straight clone reproduces faithfully;
 * we only need to pin an explicit size, a font, and a white backdrop for standalone viewing.
 */
export function svgToString(svg: SVGSVGElement): string {
	const { width, height } = resolveSize(svg);
	const clone = svg.cloneNode(true) as SVGSVGElement;

	clone.setAttribute('xmlns', SVG_NS);
	clone.setAttribute('xmlns:xlink', XLINK_NS);
	clone.setAttribute('width', String(width));
	clone.setAttribute('height', String(height));
	if (!clone.getAttribute('viewBox')) {
		clone.setAttribute('viewBox', `0 0 ${width} ${height}`);
	}
	// match the app's default sans stack so exported text keeps its look
	clone.style.fontFamily =
		"ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

	// opaque white backdrop so the chart isn't transparent in image viewers
	const bg = document.createElementNS(SVG_NS, 'rect');
	bg.setAttribute('x', '0');
	bg.setAttribute('y', '0');
	bg.setAttribute('width', '100%');
	bg.setAttribute('height', '100%');
	bg.setAttribute('fill', '#ffffff');
	clone.insertBefore(bg, clone.firstChild);

	const source = new XMLSerializer().serializeToString(clone);
	return `<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n${source}`;
}

/** Trigger a browser download of a serialized SVG source string as an .svg file. */
export function downloadSvgSource(source: string, filename: string): void {
	const name = filename.endsWith('.svg') ? filename : `${filename}.svg`;
	const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = name;
	document.body.appendChild(a);
	a.click();
	a.remove();
	URL.revokeObjectURL(url);
}

/** Trigger a browser download of the given SVG element as an .svg file. */
export function downloadSvg(svg: SVGSVGElement, filename: string): void {
	downloadSvgSource(svgToString(svg), filename);
}
