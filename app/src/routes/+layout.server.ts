import type { LayoutServerLoad } from './$types';
import type {
	ArtistHydrated,
	CollectionHydrated,
	Listener,
	MixtapeHydrated,
	ReleaseHydrated,
	TrackHydrated
} from '@soli/shared/types';
import { createApi, type Api } from '#lib/utils/api.js';

const orElse = <T>(promise: Promise<T>, fallback: T) =>
	promise.catch((err) => {
		console.error(err);
		return fallback;
	});

const loadUserData = async (api: Api, userId: string) => {
	const [
		profileData,
		collections,
		likedTracks,
		likedReleases,
		followedArtists,
		mixtapes,
		linkedArtists
	] = await Promise.all([
		orElse<Listener | null>(api.user.profile(userId), null),
		orElse<CollectionHydrated[]>(api.user.collections(userId), []),
		orElse<TrackHydrated[]>(api.user.likes(userId), []),
		orElse<ReleaseHydrated[]>(api.user.likedReleases(userId), []),
		orElse<string[]>(api.user.following(userId), []),
		orElse<MixtapeHydrated[]>(api.user.mixtapes(userId), []),
		orElse<ArtistHydrated[]>(api.user.artists(userId), [])
	]);

	return {
		profileData,
		collections,
		likedTracks,
		likedReleases,
		followedArtists,
		mixtapes,
		linkedArtists
	};
};

const noUserData = {
	profileData: null as Listener | null,
	collections: [] as CollectionHydrated[],
	likedTracks: [] as TrackHydrated[],
	likedReleases: [] as ReleaseHydrated[],
	followedArtists: [] as string[],
	mixtapes: [] as MixtapeHydrated[],
	linkedArtists: [] as ArtistHydrated[]
};

export const load: LayoutServerLoad = async ({ locals: { session, user }, cookies, fetch }) => {
	const userData = session ? await loadUserData(createApi(fetch), session.user.id) : noUserData;

	return {
		session,
		user,
		...userData,
		cookies: cookies.getAll()
	};
};
