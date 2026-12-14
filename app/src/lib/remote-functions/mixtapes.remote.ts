import { form } from '$app/server';
import { API_BASE } from '$lib/global/config';
import * as z from 'zod';
import { authedHeaders } from './auth-check';

const MakeMixtapeForm = z.object({
	name: z.string().min(3).max(100),
	description: z.string().max(500).optional()
});

const AddTrackToMixtape = z.object({
	mixtapeId: z.string(),
	trackId: z.string()
});

export const makeMixtape = form(MakeMixtapeForm, async ({ name, description }) => {
	await fetch(`${API_BASE}/mixtapes`, {
		method: 'POST',
		headers: authedHeaders(),
		body: JSON.stringify({ name, description })
	});
});

export const deleteMixtape = form(z.object({ mixtapeId: z.string() }), async ({ mixtapeId }) => {
	await fetch(`${API_BASE}/mixtapes/${mixtapeId}`, {
		method: 'DELETE',
		headers: authedHeaders()
	});
});

export const addTrackToMixtape = form(AddTrackToMixtape, async ({ mixtapeId, trackId }) => {
	await fetch(`${API_BASE}/mixtapes/${mixtapeId}`, {
		method: 'PATCH',
		headers: authedHeaders(),
		body: JSON.stringify({ trackId })
	});
});
