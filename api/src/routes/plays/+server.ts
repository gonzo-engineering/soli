import { TABLES } from '@soli/shared/config';
import { supabase } from '$lib/server/supabase';
import { isUuid } from '@soli/shared/utils';
import { requireUser } from '$lib/server/auth';
import type {RequestHandler } from '@sveltejs/kit';

// Start a play: checks the track is playable and the listener can afford it.
// Nothing is charged yet; that happens on commit, once the listen threshold has passed.
export const POST: RequestHandler = async ({ request }) => {
	const user = await requireUser(request);
	const { trackId } = await request.json().catch(() => ({}));
	if (!isUuid(trackId)) return Response.json({ error: 'Missing trackId' }, { status: 400 });

	// No pinned location means there is nothing to stream, so don't open a session for it.
	const { data: track, error: trackError } = await supabase
		.from(TABLES.tracks)
		.select('ipfs_cid')
		.eq('id', trackId)
		.maybeSingle();
	if (trackError) {
		console.error('Error loading track:', trackError);
		return Response.json({ error: 'Failed to start play' }, { status: 500 });
	}
	if (!track?.ipfs_cid) return Response.json({ error: 'Track is not playable' }, { status: 404 });

	const { data, error } = await supabase.rpc('start_play_session', {
		p_user_id: user.id,
		p_track_id: trackId
	});

	if (error) {
		if (error.message.includes('track_not_playable')) {
			return Response.json({ error: 'Track is not playable' }, { status: 404 });
		}
		if (error.message.includes('insufficient_tokens')) {
			return Response.json({ error: 'Not enough tokens' }, { status: 402 });
		}
		console.error('Error starting play session:', error);
		return Response.json({ error: 'Failed to start play' }, { status: 500 });
	}

	const session = data?.[0];
	if (!session) return Response.json({ error: 'Failed to start play' }, { status: 500 });
	return Response.json({
		sessionId: session.session_id,
		price: session.session_price,
		cid: track.ipfs_cid
	});
};
