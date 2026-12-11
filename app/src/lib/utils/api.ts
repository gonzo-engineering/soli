import { API_BASE } from '$lib/global/config';
import { createApiClient } from '@soli/shared/api';
import { error } from '@sveltejs/kit';

// App-side API client. Pass in the `fetch` from a load function so SvelteKit can
// dedupe, inline and forward credentials; failures become a 502 error page.
export const createApi = (fetch: typeof globalThis.fetch) =>
	createApiClient({
		baseUrl: API_BASE,
		fetch,
		onError: (err) => {
			console.error(err.message);
			error(502, 'Could not load data');
		}
	});

export type Api = ReturnType<typeof createApi>;
