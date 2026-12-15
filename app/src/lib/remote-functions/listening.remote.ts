import { command } from '$app/server';
import { PUBLIC_GATEWAY_URL } from '$env/static/public';
import { API_BASE } from '$lib/global/config';
import * as z from 'zod';
import { authedHeaders } from './auth-check';

// Opens a play session. Nothing is charged yet.
// 'unavailable' means the track has no encrypted copy, so there is nothing to play.
export const startPlay = command(z.string(), async (trackId) => {
	const response = await fetch(`${API_BASE}/plays`, {
		method: 'POST',
		headers: authedHeaders(),
		body: JSON.stringify({ trackId })
	});
	if (response.status === 404) return { status: 'unavailable' as const };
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
