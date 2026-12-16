import type { PageServerLoad } from './$types';
import { createApi } from '$lib/utils/api';
import { uniqueGenres, withReleases } from '$lib/utils/releases';

// The same pick all day (UTC), so the home page doesn't change on every visit and can be cached.
// The day number is hashed first so the pick doesn't just walk down the list.
const artistOfTheDay = <T>(artists: T[]): T | undefined => {
	let hash = Math.floor(Date.now() / 86_400_000);
	hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
	hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
	hash ^= hash >>> 16;
	return artists[(hash >>> 0) % (artists.length || 1)];
};

export const load: PageServerLoad = async ({ fetch }) => {
	const api = createApi(fetch);

	// Nothing here depends on who is looking, so the page is the same for everyone
	const [allArtists, releases, labels] = await Promise.all([
		api.artists(),
		api.releases(),
		api.labels()
	]);

	// Artists (only those with at least one release)
	const artists = withReleases(allArtists, releases);
	const featuredArtist = artistOfTheDay(artists);

	const artistsOrganised = {
		featured: featuredArtist,
		other: artists.filter((artist) => artist.id !== featuredArtist?.id)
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
