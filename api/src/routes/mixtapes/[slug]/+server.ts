import { handlePostgrestQuery, supabase } from '$lib/server/supabase';
import { TABLES } from '@soli/shared/config';
import { isUuid } from '@soli/shared/utils';
import { rejectUnlessOwner, requireUser } from '$lib/server/auth';
import type { RequestHandler } from '@sveltejs/kit';

export const GET: RequestHandler = async ({ params }) => {
	return handlePostgrestQuery(
		async () => supabase.from(TABLES.mixtapesRich).select('*').eq('id', params.slug).single(),
		{ errorMessage: 'Failed to fetch mixtape' }
	);
};

// Adds a track to one of the signed-in listener's own mixtapes.
export const PATCH: RequestHandler = async ({ request, params }) => {
	const user = await requireUser(request);
	const mixtapeId = params.slug;
	const notOwner = await rejectUnlessOwner(TABLES.mixtapes, mixtapeId, user.id);
	if (notOwner) return notOwner;

	const { trackId } = await request.json().catch(() => ({}));

	if (!isUuid(trackId)) {
		return Response.json({ error: 'Missing track ID' }, { status: 400 });
	}

	const { error } = await supabase
		.from(TABLES.mixtapeTracks)
		.insert({ mixtape_id: mixtapeId, track_id: trackId });

	if (error) {
		return Response.json({ error: 'Failed to add track to mixtape' }, { status: 500 });
	}

	return Response.json({ success: true });
};

// Deletes one of the signed-in listener's own mixtapes.
export const DELETE: RequestHandler = async ({ request, params }) => {
	const user = await requireUser(request);
	const mixtapeId = params.slug;
	const notOwner = await rejectUnlessOwner(TABLES.mixtapes, mixtapeId, user.id);
	if (notOwner) return notOwner;

	const { error } = await supabase
		.from(TABLES.mixtapes)
		.delete()
		.eq('id', mixtapeId)
		.eq('user_id', user.id);

	if (error) {
		console.error('Error deleting mixtape:', error);
		return Response.json({ error: 'Failed to delete mixtape' }, { status: 500 });
	}

	return Response.json({ success: true });
};
