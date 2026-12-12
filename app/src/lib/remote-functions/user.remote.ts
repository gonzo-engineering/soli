import { form, query } from '$app/server';
import { API_BASE, REQUEST_HEADER_BOILERPLATE } from '#lib/global/config.js';
import * as z from 'zod';
import { requireAuth } from './auth-check';
import { createApi } from '#lib/utils/api.js';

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

export const toggleFollowedArtist = form(
	ToggleFollowedArtistForm,
	async ({ artistID, addOrRemove }) => {
		const userId = requireAuth().id;

		await fetch(`${API_BASE}/users/${userId}/following`, {
			method: addOrRemove === 'remove' ? 'DELETE' : 'POST',
			headers: REQUEST_HEADER_BOILERPLATE,
			body: JSON.stringify({ artistId: artistID })
		});
	}
);

export const toggleLikedRelease = form(
	ToggleLikedReleaseForm,
	async ({ releaseId, addOrRemove }) => {
		await createApi(fetch).setLikedRelease(requireAuth().id, releaseId, addOrRemove);
	}
);

export const toggleLikedTrack = form(ToggleLikedTrackForm, async ({ trackId, addOrRemove }) => {
	const userId = requireAuth().id;

	await fetch(`${API_BASE}/users/${userId}/likes`, {
		method: addOrRemove === 'remove' ? 'DELETE' : 'POST',
		headers: REQUEST_HEADER_BOILERPLATE,
		body: JSON.stringify({ trackId })
	});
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
