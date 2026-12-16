import { form, getRequestEvent, query } from '$app/server';
import type { CollectionHydrated } from '@soli/shared/types';
import { API_BASE } from '$lib/global/config';
import * as z from 'zod';
import { authedApi, authedHeaders, requireAuth } from './auth-check';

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

/** The signed-in listener's own collections. Guests get an empty list. */
export const getMyCollections = query(async (): Promise<CollectionHydrated[]> => {
	const userId = getRequestEvent().locals.user?.id;
	return userId ? authedApi(fetch).user.collections(userId) : [];
});

// A single-flight mutation: the fresh list travels back in the same response as the form. The
// form itself has already succeeded by now, so a failure here only leaves the list stale.
const sendFreshCollections = async () => {
	try {
		getMyCollections().set(await authedApi(fetch).user.collections(requireAuth().id));
	} catch (err) {
		console.error('Could not refresh collections', err);
	}
};

export const makeCollection = form(MakeCollectionForm, async ({ name, description }) => {
	await fetch(`${API_BASE}/collections`, {
		method: 'POST',
		headers: authedHeaders(),
		body: JSON.stringify({ name, description })
	});
	await sendFreshCollections();
});

export const deleteCollection = form(DeleteCollectionForm, async ({ collectionId }) => {
	await fetch(`${API_BASE}/collections/${collectionId}`, {
		method: 'DELETE',
		headers: authedHeaders()
	});
	await sendFreshCollections();
});

export const addOrRemoveReleaseFromCollection = form(
	AddOrRemoveReleaseFromCollectionForm,
	async ({ collectionId, releaseId, addOrRemove }) => {
		await fetch(`${API_BASE}/collections/${collectionId}`, {
			method: 'PATCH',
			headers: authedHeaders(),
			body: JSON.stringify({ releaseId, addOrRemove })
		});
		await sendFreshCollections();
	}
);
