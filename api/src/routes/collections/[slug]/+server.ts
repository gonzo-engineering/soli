import { handlePostgrestQuery, supabase } from '$lib/server/supabase';
import { TABLES } from '@soli/shared/config';
import { isUuid } from '@soli/shared/utils';
import { rejectUnlessOwner, requireUser } from '$lib/server/auth';
import type { RequestHandler } from '@sveltejs/kit';

export const GET: RequestHandler = async ({ params }) => {
	return handlePostgrestQuery(
		async () => supabase.from(TABLES.collectionsRich).select('*').eq('id', params.slug).single(),
		{ errorMessage: 'Failed to fetch collection' }
	);
};

// Adds a release to, or removes one from, one of the signed-in listener's own collections.
export const PATCH: RequestHandler = async ({ request, params }) => {
	const user = await requireUser(request);
	const collectionId = params.slug;
	const notOwner = await rejectUnlessOwner(TABLES.collections, collectionId, user.id);
	if (notOwner) return notOwner;

	const { releaseId, addOrRemove } = await request.json().catch(() => ({}));

	if (!isUuid(releaseId)) {
		return Response.json({ error: 'Missing release ID' }, { status: 400 });
	}

	if (addOrRemove === 'remove') {
		const { error } = await supabase
			.from(TABLES.collectionReleases)
			.delete()
			.eq('collection_id', collectionId)
			.eq('release_id', releaseId);

		if (error) {
			console.error('Error removing release from collection:', error);
			return Response.json({ error: 'Failed to remove release from collection' }, { status: 500 });
		}

		return Response.json({ success: true });
	}

	const { error } = await supabase
		.from(TABLES.collectionReleases)
		.insert({ collection_id: collectionId, release_id: releaseId });

	if (error) {
		console.error('Error adding release to collection:', error);
		return Response.json({ error: 'Failed to add release to collection' }, { status: 500 });
	}

	return Response.json({ success: true });
};

// Deletes one of the signed-in listener's own collections.
export const DELETE: RequestHandler = async ({ request, params }) => {
	const user = await requireUser(request);
	const collectionId = params.slug;
	const notOwner = await rejectUnlessOwner(TABLES.collections, collectionId, user.id);
	if (notOwner) return notOwner;

	const { error } = await supabase
		.from(TABLES.collections)
		.delete()
		.eq('id', collectionId)
		.eq('user_id', user.id);

	if (error) {
		console.error('Error deleting collection:', error);
		return Response.json({ error: 'Failed to delete collection' }, { status: 500 });
	}

	return Response.json({ success: true });
};
