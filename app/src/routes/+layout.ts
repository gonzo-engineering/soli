import { createBrowserClient, createServerClient, isBrowser } from '@supabase/ssr';
import type { Session } from '@supabase/supabase-js';
import type { AuthUser } from '@soli/shared/auth';
import type { LayoutLoad } from './$types';
import { PUBLIC_SUPABASE_ANON_KEY, PUBLIC_SUPABASE_URL } from '$lib/global/config';

export const load: LayoutLoad = async ({ fetch, data, depends }) => {
	depends('supabase:auth');

	const supabase = isBrowser()
		? createBrowserClient(PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY, {
				global: {
					fetch
				}
			})
		: createServerClient(PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY, {
				global: {
					fetch
				},
				cookies: {
					getAll() {
						return data.cookies;
					}
				}
			});

	/**
	 * On the server, the session and user come from the root server layout, which has already
	 * validated them with Supabase (see `safeGetSession`), so there is no need to ask again. In the
	 * browser, the session is read from the cookies so that a sign-in or sign-out shows up here.
	 * The user is only used to decide what to show; the server checks it again for anything private.
	 */
	let session: Session | null = data.session;
	let user: AuthUser | null = data.user;

	if (isBrowser()) {
		session = (await supabase.auth.getSession()).data.session;
		user = session?.user ?? null;
	}

	return {
		supabase,
		session,
		user,
		profileData: data.profileData,
		linkedArtists: data.linkedArtists
	};
};
