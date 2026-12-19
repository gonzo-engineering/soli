import { PUBLIC_SUPABASE_ANON_KEY, PUBLIC_SUPABASE_URL } from '$lib/global/config';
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
			/**
			 * SvelteKit's cookies API requires `path` to be explicitly set in
			 * the cookie options. Setting `path` to `/` replicates previous/
			 * standard behavior.
			 */
			setAll: (cookiesToSet) => {
				cookiesToSet.forEach(({ name, value, options }) => {
					event.cookies.set(name, value, { ...options, path: '/' });
				});
			}
		}
	});

	/**
	 * Unlike `supabase.auth.getSession()`, which returns the session _without_
	 * validating the JWT, this function also verifies the JWT's signature (with
	 * `getClaims()`) before returning the session. Tokens signed with an asymmetric
	 * key are checked here against the public keys; older ones, signed with the
	 * legacy secret, are still checked by asking Supabase.
	 */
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
			// JWT validation has failed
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

	if (!event.locals.session && event.url.pathname.startsWith('/me')) {
		redirect(303, '/login');
	}
	return resolve(event);
};
export const handle: Handle = sequence(supabase, authGuard);
