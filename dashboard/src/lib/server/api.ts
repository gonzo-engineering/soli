import { getRequestEvent } from '$app/server';
import { API_BASE, DASHBOARD_BASE } from '$lib/config';
import { createApiClient } from '@soli/shared/api';
import { error } from '@sveltejs/kit';

// Dashboard-side API client. The API's CORS check expects the dashboard's origin,
// so it is sent on every request. Failures throw an `ApiError`.
export const createApi = (fetch?: typeof globalThis.fetch) =>
	createApiClient({
		baseUrl: API_BASE,
		fetch,
		headers: { origin: DASHBOARD_BASE }
	});

// Like createApi, but every request carries the signed-in artist's access token, for API routes
// that check who is asking. Only for use while handling a request (e.g. in a remote function).
export const createAuthedApi = () => {
	const accessToken = getRequestEvent().locals.session?.access_token;
	if (!accessToken) error(401, 'You are signed out. Sign in again and retry.');
	return createApiClient({
		baseUrl: API_BASE,
		headers: { origin: DASHBOARD_BASE, authorization: `Bearer ${accessToken}` }
	});
};
