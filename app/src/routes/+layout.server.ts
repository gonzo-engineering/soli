import type { LayoutServerLoad } from './$types';
import type {
	ArtistHydrated,
	CollectionHydrated,
	Listener,
	MixtapeHydrated
} from '@soli/shared/types';
import { createApi, type Api } from '$lib/utils/api';

const orElse = <T>(promise: Promise<T>, fallback: T) =>
	promise.catch((err) => {
		console.error(err);
		return fallback;
	});

const loadUserData = async (api: Api, userId: string) => {
	const [profileData, collections, mixtapes, linkedArtists] = await Promise.all([
		orElse<Listener | null>(api.user.profile(userId), null),
		orElse<CollectionHydrated[]>(api.user.collections(userId), []),
		orElse<MixtapeHydrated[]>(api.user.mixtapes(userId), []),
		orElse<ArtistHydrated[]>(api.user.artists(userId), [])
	]);

	return {
		profileData,
		collections,
		mixtapes,
		linkedArtists
	};
};

const noUserData = {
	profileData: null as Listener | null,
	collections: [] as CollectionHydrated[],
	mixtapes: [] as MixtapeHydrated[],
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

	// The listener's own data (balance, library) is only given to them, so call as them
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
