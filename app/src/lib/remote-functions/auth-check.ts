import { getRequestEvent } from '$app/server';
import { REQUEST_HEADER_BOILERPLATE } from '$lib/global/config';
import type { User } from '@supabase/supabase-js';

export const requireAuth = () => {
	const { locals } = getRequestEvent();

	if (!locals.user) {
		throw new Error('User is not authenticated');
	}

	return locals.user as User;
};

// Headers for calling the API as the signed-in listener. The API identifies callers by their
// Supabase access token, never by anything in a request body.
export const authedHeaders = () => {
	requireAuth();
	const token = getRequestEvent().locals.session?.access_token;
	if (!token) throw new Error('User is not authenticated');
	return { ...REQUEST_HEADER_BOILERPLATE, authorization: `Bearer ${token}` };
};
