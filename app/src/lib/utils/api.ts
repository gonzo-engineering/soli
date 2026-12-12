import { API_BASE } from '#lib/global/config.js';
import { createApiClient } from '@soli/shared/api';
import { error } from '@sveltejs/kit';

// App-side API client. In a load function, pass SvelteKit's `fetch` so it can dedupe and
// inline requests; elsewhere (e.g. remote functions) omit it. Failures become a 502 error.
export const createApi = (fetch?: typeof globalThis.fetch) =>
	createApiClient({
		baseUrl: API_BASE,
		fetch,
		onError: (err) => {
			console.error(err.message);
			error(502, 'Could not load data');
		}
	});

export type Api = ReturnType<typeof createApi>;
