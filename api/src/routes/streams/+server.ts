import { isUuid } from '@soli/shared/utils';
import { requireUser } from '$lib/server/auth';
import { supabase } from '$lib/server/supabase';
import type { RequestHandler } from '@sveltejs/kit';

// Charge for, and log, a play of a track that isn't encrypted yet (encrypted tracks are charged
// when their play session commits). Who listened, who gets paid and how much all come from the
// database, so nothing in the body can be used to inflate an artist's earnings.
export const POST: RequestHandler = async ({ request }) => {
	const user = await requireUser(request);
	const { streamId, trackId } = await request.json().catch(() => ({}));

	if (!isUuid(streamId) || !isUuid(trackId)) {
		return Response.json({ error: 'streamId and trackId are required' }, { status: 400 });
	}

	const { data, error } = await supabase.rpc('record_legacy_stream', {
		p_user_id: user.id,
		p_track_id: trackId,
		p_stream_id: streamId
	});

	if (error) {
		if (error.message.includes('track_not_found')) {
			return Response.json({ error: 'Track not found' }, { status: 404 });
		}
		if (error.message.includes('insufficient_tokens')) {
			return Response.json({ error: 'Not enough tokens' }, { status: 402 });
		}
		console.error('Error recording stream:', error);
		return Response.json({ error: 'Failed to record stream' }, { status: 500 });
	}

	const result = data?.[0];
	if (!result) return Response.json({ error: 'Failed to record stream' }, { status: 500 });
	return Response.json({
		charged: result.charged,
		balance: result.balance,
		alreadyRecorded: result.already_recorded
	});
};
