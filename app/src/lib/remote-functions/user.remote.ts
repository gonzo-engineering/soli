import { form, getRequestEvent, query } from '$app/server';
import type { ReleaseHydrated, TrackHydrated } from '@soli/shared/types';
import { API_BASE, REQUEST_HEADER_BOILERPLATE } from '$lib/global/config';
import * as z from 'zod';
import { requireAuth } from './auth-check';
import { createApi } from '$lib/utils/api';

const ToggleLikedTrackForm = z.object({
	trackId: z.string(),
	addOrRemove: z.enum(['add', 'remove'])
});

const ToggleLikedReleaseForm = z.object({
	releaseId: z.string(),
	addOrRemove: z.enum(['add', 'remove'])
});

const ToggleFollowedArtistForm = z.object({
	artistID: z.string(),
	addOrRemove: z.enum(['add', 'remove'])
});

/** The IDs of the artists the signed-in listener follows. Guests get an empty list. */
export const getFollowedArtistIds = query(async (): Promise<string[]> => {
	const userId = getRequestEvent().locals.user?.id;
	return userId ? createApi(fetch).user.following(userId) : [];
});

export const toggleFollowedArtist = form(
	ToggleFollowedArtistForm,
	async ({ artistID, addOrRemove }) => {
		const userId = requireAuth().id;

		const response = await fetch(`${API_BASE}/users/${userId}/following`, {
			method: addOrRemove === 'remove' ? 'DELETE' : 'POST',
			headers: REQUEST_HEADER_BOILERPLATE,
			body: JSON.stringify({ artistId: artistID })
		});

		if (!response.ok) {
			throw new Error(`Could not ${addOrRemove} followed artist (${response.status})`);
		}

		// A single-flight mutation: the fresh list travels back in this same response.
		getFollowedArtistIds().set(await createApi(fetch).user.following(userId));
	}
);

/** The signed-in listener's collection (liked releases), in full. Guests get an empty list. */
export const getLikedReleases = query(async (): Promise<ReleaseHydrated[]> => {
	const userId = getRequestEvent().locals.user?.id;
	return userId ? createApi(fetch).user.likedReleases(userId) : [];
});

/** Just the IDs, which is all a like button needs. See `getLikedTrackIds`. */
export const getLikedReleaseIds = query(async (): Promise<string[]> => {
	const likedReleases = await getLikedReleases();
	return likedReleases.map((release) => release.id);
});

export const toggleLikedRelease = form(
	ToggleLikedReleaseForm,
	async ({ releaseId, addOrRemove }) => {
		const api = createApi(fetch);
		const userId = requireAuth().id;

		await api.setLikedRelease(userId, releaseId, addOrRemove);

		// A single-flight mutation: the fresh lists travel back in this same response.
		const likedReleases = await api.user.likedReleases(userId);
		getLikedReleases().set(likedReleases);
		getLikedReleaseIds().set(likedReleases.map((release) => release.id));
	}
);

/** The signed-in listener's liked tracks, in full. Guests get an empty list. */
export const getLikedTracks = query(async (): Promise<TrackHydrated[]> => {
	const userId = getRequestEvent().locals.user?.id;
	return userId ? createApi(fetch).user.likes(userId) : [];
});

/**
 * Just the IDs of the liked tracks, which is all a like button needs. It is separate from
 * `getLikedTracks` so an optimistic "like" can add an ID without having the whole track.
 */
export const getLikedTrackIds = query(async (): Promise<string[]> => {
	const likedTracks = await getLikedTracks();
	return likedTracks.map((track) => track.id);
});

export const toggleLikedTrack = form(ToggleLikedTrackForm, async ({ trackId, addOrRemove }) => {
	const userId = requireAuth().id;

	const response = await fetch(`${API_BASE}/users/${userId}/likes`, {
		method: addOrRemove === 'remove' ? 'DELETE' : 'POST',
		headers: REQUEST_HEADER_BOILERPLATE,
		body: JSON.stringify({ trackId })
	});

	if (!response.ok) {
		throw new Error(`Could not ${addOrRemove} liked track (${response.status})`);
	}

	// A single-flight mutation: the fresh lists travel back in this same response. Setting a query
	// here also stops SvelteKit re-running every load function after the form succeeds.
	const likedTracks = await createApi(fetch).user.likes(userId);
	getLikedTracks().set(likedTracks);
	getLikedTrackIds().set(likedTracks.map((track) => track.id));
});

export const tokensCheckout = query(
	z.object({
		balance: z.number(),
		topUpAmount: z.number()
	}),
	async ({ balance, topUpAmount }) => {
		const userId = requireAuth().id;
		const response = await fetch(`${API_BASE}/checkout`, {
			method: 'POST',
			headers: REQUEST_HEADER_BOILERPLATE,
			body: JSON.stringify({
				userId,
				balance,
				topUpAmount
			})
		});

		if (!response.ok) {
			console.error('Error initiating checkout:', response.statusText);
			return { url: null, error: new Error(response.statusText) };
		}

		const data = await response.json();
		return { url: data.url, error: null };
	}
);

export const updateUserTokensBalance = query(
	z.object({
		userId: z.string(),
		tokens: z.number(),
		addOrSubtract: z.enum(['add', 'subtract'])
	}),
	async ({ userId, tokens, addOrSubtract }) => {
		const balanceChange = addOrSubtract === 'add' ? tokens : -tokens;
		const response = await fetch(`${API_BASE}/users/${userId}`, {
			method: 'PATCH',
			headers: REQUEST_HEADER_BOILERPLATE,
			body: JSON.stringify({ balanceChange })
		});

		if (response.ok) {
			console.log('User tokens balance updated successfully');
			return { success: true };
		} else {
			console.error('Error updating user tokens balance:', response.statusText);
			return { success: false };
		}
	}
);

export const updateUserSettings = form(
	z.object({
		firstName: z.string().min(1),
		payPerStream: z.number().min(1).max(5)
	}),
	async ({ firstName, payPerStream }) => {
		const userId = requireAuth().id;
		const response = await fetch(`${API_BASE}/users/${userId}`, {
			method: 'PATCH',
			headers: REQUEST_HEADER_BOILERPLATE,
			body: JSON.stringify({
				updateProfileInfo: {
					first_name: firstName,
					pay_per_stream: payPerStream
				}
			})
		});

		if (!response.ok) {
			throw new Error('Failed to update user settings');
		}

		return { success: true };
	}
);
