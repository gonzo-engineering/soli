import { getRequestEvent } from '$app/server';
import { REQUEST_HEADER_BOILERPLATE } from '$lib/global/config';
import { createApi } from '$lib/utils/api';
import type { User } from '@supabase/supabase-js';

export const requireAuth = () => {
	const { locals } = getRequestEvent();

	if (!locals.user) {
		throw new Error('User is not authenticated');
	}

	return locals.user as User;
};

// The API identifies callers by their Supabase access token, never by anything in a request body.
const requireAccessToken = () => {
	requireAuth();
	const token = getRequestEvent().locals.session?.access_token;
	if (!token) throw new Error('User is not authenticated');
	return token;
};

// Headers for calling the API as the signed-in listener.
export const authedHeaders = () => ({
	...REQUEST_HEADER_BOILERPLATE,
	authorization: `Bearer ${requireAccessToken()}`
});

// An API client that calls as the signed-in listener, for their own likes, follows and so on.
export const authedApi = (fetch?: typeof globalThis.fetch) =>
	createApi(fetch, requireAccessToken());
