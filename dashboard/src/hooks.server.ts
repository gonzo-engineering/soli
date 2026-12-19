import { PUBLIC_SUPABASE_ANON_KEY, PUBLIC_SUPABASE_URL } from '$lib/config';
import { createServerClient } from '@supabase/ssr';
import { redirect, type Handle } from '@sveltejs/kit';
import { sequence } from '@sveltejs/kit/hooks';
import { createJwksCache, verifyAccessToken } from '@soli/shared/auth';

// Kept between requests, unlike the Supabase client, so checking a token needs no call to Supabase
const getJwks = createJwksCache(`${PUBLIC_SUPABASE_URL}/auth/v1/.well-known/jwks.json`, {
	apikey: PUBLIC_SUPABASE_ANON_KEY
});

export const supabase: Handle = async ({ event, resolve }) => {
	event.locals.supabase = createServerClient(PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY, {
		cookies: {
			getAll: () => event.cookies.getAll(),
			setAll: (cookiesToSet) => {
				cookiesToSet.forEach(({ name, value, options }) => {
					event.cookies.set(name, value, { ...options, path: '/' });
				});
			}
		}
	});
	event.locals.safeGetSession = async () => {
		const {
			data: { session }
		} = await event.locals.supabase.auth.getSession();
		if (!session) {
			return { session: null, user: null };
		}

		const user = await verifyAccessToken(
			event.locals.supabase.auth,
			session.access_token,
			await getJwks()
		);
		if (!user) {
			return { session: null, user: null };
		}

		return { session, user };
	};

	return resolve(event, {
		filterSerializedResponseHeaders(name) {
			return name === 'content-range' || name === 'x-supabase-api-version';
		}
	});
};

const authGuard: Handle = async ({ event, resolve }) => {
	const { session, user } = await event.locals.safeGetSession();
	event.locals.session = session;
	event.locals.user = user;

	if (!event.locals.session && event.url.pathname === '/') {
		redirect(303, '/login');
	}

	return resolve(event);
};

export const handle: Handle = sequence(supabase, authGuard);
