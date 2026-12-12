import type { Handle } from '@sveltejs/kit';
import { APP_BASE, DASHBOARD_BASE } from '$lib/server/config';
import { dev } from '$app/environment';

const domainsWithAccessToAPI = [APP_BASE, DASHBOARD_BASE, 'https://checkout.stripe.com'];
// `*` does not cover Authorization in browsers, so it has to be named explicitly
const ALLOWED_HEADERS = '*, Authorization';
const publicEndpoints = ['/', '/checkout/success'];

const appendHeaders = (response: Response, origin: string | null) => {
	response.headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
	response.headers.set('Access-Control-Allow-Headers', ALLOWED_HEADERS);
	if (origin && domainsWithAccessToAPI.includes(origin)) {
		response.headers.set('Access-Control-Allow-Origin', origin);
	}
	return response;
};

export const handle: Handle = async ({ resolve, event }) => {
	const origin = event.request.headers.get('origin');

	if (event.request.method === 'OPTIONS') {
		return new Response(null, {
			status: 204,
			headers: {
				'Access-Control-Allow-Origin':
					origin && domainsWithAccessToAPI.includes(origin) ? origin : '',
				'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
				'Access-Control-Allow-Headers': ALLOWED_HEADERS
			}
		});
	}

	if (publicEndpoints.includes(event.url.pathname)) {
		const response = await resolve(event);
		appendHeaders(response, origin);
		return response;
	}

	const originIsAllowed = !origin || domainsWithAccessToAPI.includes(origin);

	if (!originIsAllowed && !dev) {
		console.error(`Unauthorized access attempt from origin: ${origin}`);
		return new Response('Unauthorised', { status: 401 });
	}

	const response = await resolve(event);
	appendHeaders(response, origin);
	return response;
};
