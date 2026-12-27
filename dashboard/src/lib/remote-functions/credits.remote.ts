import { query } from '$app/server';
import { createApi, createAuthedApi } from '$lib/server/api';
import * as z from 'zod';

// The other artists credited on a track. Only the track's own artist can read this.
export const getTrackCredits = query(z.string(), async (trackId) => {
	return createAuthedApi().trackCredits(trackId);
});

// The tracks other artists have credited this artist on, whatever the artist's answer so far
export const getArtistCredits = query(z.string(), async (artistId) => {
	return createAuthedApi().artistCredits(artistId);
});

// Everyone who can be credited, for the picker
export const getAllArtists = query(async () => {
	const artists = await createApi().artists();
	return artists.sort((a, b) => a.name.localeCompare(b.name));
});
