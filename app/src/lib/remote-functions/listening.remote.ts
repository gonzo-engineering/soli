import { command, getRequestEvent, query } from '$app/server';
import { PUBLIC_GATEWAY_URL } from '$env/static/public';
import { API_BASE, REQUEST_HEADER_BOILERPLATE } from '$lib/global/config';
import * as z from 'zod';
import { requireAuth } from './auth-check';

// The API identifies listeners by their Supabase access token, not by anything in the body.
const authedHeaders = () => {
	requireAuth();
	const token = getRequestEvent().locals.session?.access_token;
	if (!token) throw new Error('User is not authenticated');
	return { ...REQUEST_HEADER_BOILERPLATE, authorization: `Bearer ${token}` };
};

// Opens a play session for an encrypted track. Nothing is charged yet.
// 'legacy' means the track has no encrypted copy, so the old signed-URL path applies.
export const startPlay = command(z.string(), async (trackId) => {
	const response = await fetch(`${API_BASE}/plays`, {
		method: 'POST',
		headers: authedHeaders(),
		body: JSON.stringify({ trackId })
	});
	if (response.status === 404) return { status: 'legacy' as const };
	if (response.status === 402) return { status: 'insufficient' as const };
	if (!response.ok) throw new Error(`Failed to start play (${response.status})`);

	const { sessionId, cid } = await response.json();
	return {
		status: 'ok' as const,
		sessionId: sessionId as string,
		playlistUrl: `https://${PUBLIC_GATEWAY_URL}/ipfs/${cid}/index.m3u8`
	};
});

// Charges for a play once the listener has really listened for the threshold. The server
// refuses it if less wall-clock time than that has passed, and never charges a session twice.
export const commitPlay = command(z.string(), async (sessionId) => {
	const response = await fetch(`${API_BASE}/plays/${sessionId}/commit`, {
		method: 'POST',
		headers: authedHeaders()
	});
	if (!response.ok) {
		console.error('Error committing play:', response.status);
		return { success: false as const };
	}
	const { charged, balance } = await response.json();
	return { success: true as const, charged: charged as number, balance: balance as number };
});

export const getTrackUrl = query(z.string(), async (trackId: string) => {
	return await fetch(`${API_BASE}/media/${trackId}`, {
		headers: REQUEST_HEADER_BOILERPLATE
	}).then((res) => res.text());
});

export const logStream = query(
	z.object({
		streamId: z.string(),
		userId: z.string(),
		artistId: z.string(),
		trackId: z.string(),
		tokensUsed: z.number()
	}),
	async ({ streamId, userId, artistId, trackId, tokensUsed }) => {
		const { status } = await fetch(`${API_BASE}/streams`, {
			method: 'POST',
			headers: REQUEST_HEADER_BOILERPLATE,
			body: JSON.stringify({ streamId, userId, artistId, trackId, tokensUsed })
		});
		if (status === 200) {
			console.log('Stream logged successfully');
			return { success: true };
		} else {
			console.error('Error logging stream:', status);
			return { success: false };
		}
	}
);
