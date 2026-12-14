import { API_BASE } from '$lib/global/config';
import { createApiClient } from '@soli/shared/api';
import { error } from '@sveltejs/kit';

// App-side API client. In a load function, pass SvelteKit's `fetch` so it can dedupe and
// inline requests; elsewhere (e.g. remote functions) omit it. Failures become a 502 error.
// Pass the listener's access token only for routes that check who is asking.
export const createApi = (fetch?: typeof globalThis.fetch, accessToken?: string) =>
	createApiClient({
		baseUrl: API_BASE,
		fetch,
		headers: accessToken ? { authorization: `Bearer ${accessToken}` } : undefined,
		onError: (err) => {
			console.error(err.message);
			error(502, 'Could not load data');
		}
	});

export type Api = ReturnType<typeof createApi>;
