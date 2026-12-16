import { form, getRequestEvent, query } from '$app/server';
import type { MixtapeHydrated } from '@soli/shared/types';
import { API_BASE } from '$lib/global/config';
import * as z from 'zod';
import { authedApi, authedHeaders, requireAuth } from './auth-check';

const MakeMixtapeForm = z.object({
	name: z.string().min(3).max(100),
	description: z.string().max(500).optional()
});

const AddTrackToMixtape = z.object({
	mixtapeId: z.string(),
	trackId: z.string()
});

/** The signed-in listener's own mixtapes. Guests get an empty list. */
export const getMyMixtapes = query(async (): Promise<MixtapeHydrated[]> => {
	const userId = getRequestEvent().locals.user?.id;
	return userId ? authedApi(fetch).user.mixtapes(userId) : [];
});

// A single-flight mutation: the fresh list travels back in the same response as the form. The
// form itself has already succeeded by now, so a failure here only leaves the list stale.
const sendFreshMixtapes = async () => {
	try {
		getMyMixtapes().set(await authedApi(fetch).user.mixtapes(requireAuth().id));
	} catch (err) {
		console.error('Could not refresh mixtapes', err);
	}
};

export const makeMixtape = form(MakeMixtapeForm, async ({ name, description }) => {
	await fetch(`${API_BASE}/mixtapes`, {
		method: 'POST',
		headers: authedHeaders(),
		body: JSON.stringify({ name, description })
	});
	await sendFreshMixtapes();
});

export const deleteMixtape = form(z.object({ mixtapeId: z.string() }), async ({ mixtapeId }) => {
	await fetch(`${API_BASE}/mixtapes/${mixtapeId}`, {
		method: 'DELETE',
		headers: authedHeaders()
	});
	await sendFreshMixtapes();
});

export const addTrackToMixtape = form(AddTrackToMixtape, async ({ mixtapeId, trackId }) => {
	await fetch(`${API_BASE}/mixtapes/${mixtapeId}`, {
		method: 'PATCH',
		headers: authedHeaders(),
		body: JSON.stringify({ trackId })
	});
	await sendFreshMixtapes();
});
