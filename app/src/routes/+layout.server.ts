import type { LayoutServerLoad } from './$types';
import type { ArtistHydrated, Listener } from '@soli/shared/types';
import { createApi, type Api } from '$lib/utils/api';

const orElse = <T>(promise: Promise<T>, fallback: T) =>
	promise.catch((err) => {
		console.error(err);
		return fallback;
	});

// Only what every page needs: the nav and player use the balance and the artists the listener is
// linked to. Their mixtapes and collections are queries, asked for where they're shown.
const loadUserData = async (api: Api, userId: string) => {
	const [profileData, linkedArtists] = await Promise.all([
		orElse<Listener | null>(api.user.profile(userId), null),
		orElse<ArtistHydrated[]>(api.user.artists(userId), [])
	]);

	return { profileData, linkedArtists };
};

const noUserData = {
	profileData: null as Listener | null,
	linkedArtists: [] as ArtistHydrated[]
};

export const load: LayoutServerLoad = async ({
	locals: { session, user },
	cookies,
	fetch,
	depends
}) => {
	// Lets the player reload this (and so the listener's balance) after charging for a stream
	depends('app:profile');

	// The listener's own data (balance, linked artists) is only given to them, so call as them
	const userData = session
		? await loadUserData(createApi(fetch, session.access_token), session.user.id)
		: noUserData;

	return {
		session,
		user,
		...userData,
		cookies: cookies.getAll()
	};
};
