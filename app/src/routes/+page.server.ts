import type { PageServerLoad } from './$types';
import { createApi } from '#lib/utils/api.js';
import { uniqueGenres, withReleases } from '#lib/utils/releases.js';

export const load: PageServerLoad = async ({ parent, fetch }) => {
	const api = createApi(fetch);

	// followedArtists (IDs) already comes from the root layout
	const [{ followedArtists: followedArtistIDs }, allArtists, releases, labels] = await Promise.all([
		parent(),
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
