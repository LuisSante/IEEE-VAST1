import { TOPIC_LABELS } from '$lib/constants';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const response = await fetch('/api/visualization');

	if (!response.ok) {
		throw new Error(
			`Failed to load visualization data (${response.status}). Start the backend on port 8300.`
		);
	}

	const data = await response.json();

	// swap the backend's keyword labels for natural-language topic names
	if (data?.topics?.labels) {
		data.topics.labels = data.topics.labels.map(
			(label: string, i: number) => TOPIC_LABELS[i] ?? label
		);
	}

	return {
		visualizationData: data
	};
};
