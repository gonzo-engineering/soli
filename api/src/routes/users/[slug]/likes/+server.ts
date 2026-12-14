import { TABLES } from '@soli/shared/config';
import { supabase } from '$lib/server/supabase';
import { isUuid } from '@soli/shared/utils';
import { requireSelf } from '$lib/server/auth';
import type { RequestHandler } from '@sveltejs/kit';

// A listener's liked tracks are theirs alone to read and change.
export const GET: RequestHandler = async ({ request, params }) => {
	const { id: maybeUserID } = await requireSelf(request, params.slug);

	const { data: likedTrackIDs, error: likedTrackIDsError } = await supabase
		.from(TABLES.likedTracks)
		.select(`track_id`)
		.eq('user_id', maybeUserID);

	if (likedTrackIDsError) {
		return Response.json({ error: 'Failed to fetch liked tracks' }, { status: 500 });
	}

	const { data: likedTracks, error: likedTracksError } = await supabase
		.from(TABLES.tracksRich)
		.select('*')
		.in(
			'id',
			likedTrackIDs.map((item) => item.track_id)
		);

	if (likedTracksError) {
		return Response.json({ error: 'Failed to fetch liked tracks details' }, { status: 500 });
	}

	return Response.json(likedTracks);
};

export const POST: RequestHandler = async ({ params, request }) => {
	const { id: maybeUserID } = await requireSelf(request, params.slug);

	const { trackId } = await request.json().catch(() => ({}));

	if (!isUuid(trackId)) {
		return Response.json({ error: 'Missing track ID' }, { status: 400 });
	}

	const { error: likeError } = await supabase
		.from(TABLES.likedTracks)
		.insert({ user_id: maybeUserID, track_id: trackId });

	if (likeError) {
		return Response.json({ error: 'Failed to like track' }, { status: 500 });
	}

	return Response.json({ success: true });
};

export const DELETE: RequestHandler = async ({ params, request }) => {
	const { id: maybeUserID } = await requireSelf(request, params.slug);

	const { trackId } = await request.json().catch(() => ({}));

	if (!isUuid(trackId)) {
		return Response.json({ error: 'Missing track ID' }, { status: 400 });
	}

	const { error: unlikeError } = await supabase
		.from(TABLES.likedTracks)
		.delete()
		.eq('user_id', maybeUserID)
		.eq('track_id', trackId);

	if (unlikeError) {
		return Response.json({ error: 'Failed to unlike track' }, { status: 500 });
	}

	return Response.json({ success: true });
};
