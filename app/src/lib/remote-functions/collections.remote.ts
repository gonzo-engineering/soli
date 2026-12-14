import { form } from '$app/server';
import { API_BASE } from '$lib/global/config';
import * as z from 'zod';
import { authedHeaders } from './auth-check';

const MakeCollectionForm = z.object({
	name: z.string().min(3).max(100),
	description: z.string().max(500).optional()
});

const DeleteCollectionForm = z.object({
	collectionId: z.string()
});

const AddOrRemoveReleaseFromCollectionForm = z.object({
	collectionId: z.string(),
	releaseId: z.string(),
	addOrRemove: z.enum(['add', 'remove'])
});

export const makeCollection = form(MakeCollectionForm, async ({ name, description }) => {
	await fetch(`${API_BASE}/collections`, {
		method: 'POST',
		headers: authedHeaders(),
		body: JSON.stringify({ name, description })
	});
});

export const deleteCollection = form(DeleteCollectionForm, async ({ collectionId }) => {
	await fetch(`${API_BASE}/collections/${collectionId}`, {
		method: 'DELETE',
		headers: authedHeaders()
	});
});

export const addOrRemoveReleaseFromCollection = form(
	AddOrRemoveReleaseFromCollectionForm,
	async ({ collectionId, releaseId, addOrRemove }) => {
		await fetch(`${API_BASE}/collections/${collectionId}`, {
			method: 'PATCH',
			headers: authedHeaders(),
			body: JSON.stringify({ releaseId, addOrRemove })
		});
	}
);
