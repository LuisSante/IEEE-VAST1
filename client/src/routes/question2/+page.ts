import type { Question2Data } from '$lib/types/types';

import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const response = await fetch('/api/question2');

	if (!response.ok) {
		throw new Error(
			`Failed to load question2 data (${response.status}). Start the backend on port 8300.`
		);
	}

	return {
		question2: (await response.json()) as Question2Data
	};
};
