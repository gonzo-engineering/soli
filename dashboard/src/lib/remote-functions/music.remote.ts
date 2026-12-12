import { command, form } from '$app/server';
import { createApi } from '$lib/server/api';
import { imageFile } from '$lib/schemas';
import * as z from 'zod';

const AddReleaseForm = z.object({
	artistId: z.string(),
	releaseArtwork: imageFile,
	releaseName: z.string().min(1),
	releaseType: z.enum(['album', 'ep', 'single']),
	releaseDate: z.string(),
	releaseGenres: z.array(z.string()).optional()
});

const EditReleaseFormSchema = z.object({
	releaseId: z.string(),
	releaseName: z.string().min(1),
	releaseType: z.enum(['album', 'ep', 'single']),
	releaseDate: z.string(),
	releaseGenres: z.string().optional(),
	releaseArtwork: imageFile.optional()
});

const UploadTrackForm = z.object({
	audioFile: z.instanceof(File),
	artistId: z.string(),
	title: z.string().min(1),
	artistName: z.string().min(1),
	artistGroup: z.string().optional()
});

const AddTrackToReleaseForm = z.object({
	releaseId: z.string(),
	trackId: z.string(),
	trackNumber: z.number()
});

export const addRelease = form(AddReleaseForm, async (data) => {
	const formData = new FormData();
	formData.append('artistId', data.artistId);
	formData.append('releaseArtwork', data.releaseArtwork);
	formData.append('releaseName', data.releaseName);
	formData.append('releaseType', data.releaseType);
	formData.append('releaseDate', data.releaseDate);
	if (data.releaseGenres?.length) {
		formData.append('releaseGenres', data.releaseGenres.join(', '));
	}
	const release = await createApi().createRelease(formData);
	return { releaseId: release.id };
});

export const editRelease = form(EditReleaseFormSchema, async (data) => {
	const formData = new FormData();
	formData.append('releaseName', data.releaseName);
	formData.append('releaseType', data.releaseType);
	formData.append('releaseDate', data.releaseDate);
	formData.append('releaseGenres', data.releaseGenres ?? '');
	if (data.releaseArtwork && data.releaseArtwork.size > 0) {
		formData.append('releaseArtwork', data.releaseArtwork);
	}
	await createApi().updateRelease(data.releaseId, formData);
});

export const uploadTrack = form(UploadTrackForm, async (data) => {
	const formData = new FormData();
	formData.append('audioFile', data.audioFile);
	formData.append('artistId', data.artistId);
	formData.append('title', data.title);
	formData.append('artistName', data.artistName);
	if (data.artistGroup) {
		formData.append('artistGroup', data.artistGroup);
	}
	await createApi().createTrack(formData);
});

export const addTrackToRelease = form(AddTrackToReleaseForm, async (data) => {
	await createApi().addTrackToRelease(data);
});

// Adds tracks to a release in the order given: the first id becomes track 1, and so on.
// Keeps going if one fails, and returns the ids that couldn't be added.
export const addTracksToRelease = command(
	z.object({ releaseId: z.string(), trackIds: z.array(z.string()) }),
	async ({ releaseId, trackIds }) => {
		const api = createApi();
		const failedTrackIds: string[] = [];
		for (const [index, trackId] of trackIds.entries()) {
			try {
				await api.addTrackToRelease({ releaseId, trackId, trackNumber: index + 1 });
			} catch (err) {
				console.error('Failed to add track to release', trackId, err);
				failedTrackIds.push(trackId);
			}
		}
		return { failedTrackIds };
	}
);

// Sets the order of a release's tracks: the first id becomes track 1, and so on
export const reorderReleaseTracks = command(
	z.object({ releaseId: z.string(), trackIds: z.array(z.string()).min(1) }),
	async ({ releaseId, trackIds }) => {
		await createApi().reorderReleaseTracks(releaseId, trackIds);
	}
);

const RemoveTrackFromReleaseSchema = z.object({
	releaseId: z.string(),
	trackId: z.string()
});

export const removeTrackFromRelease = command(RemoveTrackFromReleaseSchema, async (data) => {
	await createApi().removeTrackFromRelease(data.releaseId, data.trackId);
});

export const deleteTrack = command(z.string(), async (trackId) => {
	await createApi().deleteTrack(trackId);
});

export const deleteRelease = command(z.string(), async (releaseId) => {
	await createApi().deleteRelease(releaseId);
});
