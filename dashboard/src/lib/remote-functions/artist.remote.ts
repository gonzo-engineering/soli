import { form, query } from '$app/server';
import { createApi, createAuthedApi } from '$lib/server/api';
import { imageFile } from '$lib/schemas';
import * as z from 'zod';
import { sortReleasesByDate } from '@soli/shared/utils';

const ArtistDetailsForm = z.object({
	artistId: z.string(),
	artistName: z.string().min(1),
	artistImageNew: imageFile.optional(),
	artistBio: z.string().max(1000).optional(),
	artistWebsite: z.string().optional(),
	artistLinks: z.string().optional() // JSON stringified array
});

export const updateArtistDetails = form(ArtistDetailsForm, async (data) => {
	const formData = new FormData();
	if (data.artistImageNew) {
		formData.append('artistImageNew', data.artistImageNew);
	}
	formData.append('artistName', data.artistName);
	formData.append('artistId', data.artistId);
	formData.append('artistBio', data.artistBio || '');
	formData.append('artistWebsite', data.artistWebsite || '');
	formData.append('artistLinks', data.artistLinks || '[]');
	await createAuthedApi().updateArtist(data.artistId, formData);
});

export const getArtistReleases = query(z.string(), async (artistId) => {
	return sortReleasesByDate(await createApi().artistReleases(artistId));
});

export const getArtistTracks = query(z.string(), async (artistId) => {
	const tracks = await createApi().artistTracks(artistId);
	return tracks.sort((a, b) => a.title.localeCompare(b.title));
});
