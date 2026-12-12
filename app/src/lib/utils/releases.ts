import type { ReleaseHydrated } from '@soli/shared/types';

// Artists with nothing released yet are hidden from public listings.
// Moving this into the API is a later job; until then it lives here.
export const withReleases = <T extends { id: string }>(
	artists: T[],
	releases: ReleaseHydrated[]
): T[] => {
	const artistIds = new Set(releases.map((release) => release.artist_id));
	return artists.filter((artist) => artistIds.has(artist.id));
};

export const uniqueGenres = (releases: ReleaseHydrated[]) =>
	Array.from(new Set(releases.flatMap((release) => release.genres ?? [])));
