import { command, query } from '$app/server';
import { PUBLIC_GATEWAY_URL } from '$env/static/public';
import { API_BASE, REQUEST_HEADER_BOILERPLATE } from '$lib/global/config';
import * as z from 'zod';
import { authedHeaders } from './auth-check';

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

// Charges for and logs a play of a track that isn't encrypted yet, in one server-side step.
// The server works out the listener, the artist and the price itself, so all this sends is
// which play of which track. A command, because it changes things and must never be cached.
export const recordLegacyStream = command(
	z.object({ streamId: z.string(), trackId: z.string() }),
	async ({ streamId, trackId }) => {
		const response = await fetch(`${API_BASE}/streams`, {
			method: 'POST',
			headers: authedHeaders(),
			body: JSON.stringify({ streamId, trackId })
		});
		if (response.ok) {
			const { charged, balance } = await response.json();
			return { success: true as const, charged: charged as number, balance: balance as number };
		}
		console.error('Error recording stream:', response.status);
		return { success: false as const, insufficient: response.status === 402 };
	}
);
