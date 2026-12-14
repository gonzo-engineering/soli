import type { PageServerLoad } from './$types';
import { createApi } from '$lib/utils/api';
import { uniqueGenres, withReleases } from '$lib/utils/releases';

export const load: PageServerLoad = async ({ locals, fetch }) => {
	const api = createApi(fetch);

	const userId = locals.user?.id;
	const [followedArtistIDs, allArtists, releases, labels] = await Promise.all([
		userId ? api.user.following(userId) : ([] as string[]),
		api.artists(),
		api.releases(),
		api.labels()
	]);

	// Artists (only those with at least one release)
	const artists = withReleases(allArtists, releases);
	const followedArtists = artists.filter((artist) => followedArtistIDs.includes(artist.id));
	const otherArtists = artists.filter((artist) => !followedArtistIDs.includes(artist.id));
	const featuredArtist = otherArtists[Math.floor(Math.random() * otherArtists.length)];

	const artistsOrganised = {
		featured: featuredArtist,
		followed: followedArtists,
		other: otherArtists.filter((artist) => artist.id !== featuredArtist?.id)
	};

	// Releases
	const latestOfType = (type: string) =>
		releases.filter((release) => release.release_type === type).slice(0, 6);

	const latestReleases = [
		{ label: 'Albums', releases: latestOfType('album') },
		{ label: 'EPs', releases: latestOfType('ep') },
		{ label: 'Singles', releases: latestOfType('single') }
	];

	return {
		artists: artistsOrganised,
		latestReleases,
		labels,
		genres: uniqueGenres(releases)
	};
};
