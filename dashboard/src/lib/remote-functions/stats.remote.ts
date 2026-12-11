import { query } from '$app/server';
import { createApi } from '$lib/server/api';
import * as z from 'zod';

export const getArtistStreams = query(z.string(), async (artistId) => {
	return createApi().artistStreams(artistId);
});
