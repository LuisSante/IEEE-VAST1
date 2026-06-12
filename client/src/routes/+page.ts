import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const response = await fetch('/api/visualization');

	if (!response.ok) {
		throw new Error(
			`Failed to load visualization data (${response.status}). Start the backend on port 8300.`
		);
	}

	return {
		visualizationData: await response.json()
	};
};
