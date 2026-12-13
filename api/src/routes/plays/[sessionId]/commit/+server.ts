import { STREAM_THRESHOLD_SECONDS } from '@soli/shared/config';
import { supabase } from '$lib/server/supabase';
import { isUuid } from '@soli/shared/utils';
import { requireUser } from '$lib/server/auth';
import type {RequestHandler } from '@sveltejs/kit';

// Charge for a play and log the stream, atomically. The threshold is checked against
// the database clock, so a client can't claim it listened for longer than it did.
// Safe to call more than once: a committed session is never charged twice.
export const POST: RequestHandler = async ({ request, params }) => {
	const user = await requireUser(request);
	if (!isUuid(params.sessionId)) return Response.json({ error: 'Invalid session' }, { status: 400 });

	const { data, error } = await supabase.rpc('commit_play_session', {
		p_user_id: user.id,
		p_session_id: params.sessionId,
		p_threshold_seconds: STREAM_THRESHOLD_SECONDS
	});

	if (error) {
		if (error.message.includes('session_not_found')) {
			return Response.json({ error: 'Play session not found' }, { status: 404 });
		}
		if (error.message.includes('too_early')) {
			return Response.json({ error: 'Listen threshold not reached yet' }, { status: 409 });
		}
		if (error.message.includes('insufficient_tokens')) {
			return Response.json({ error: 'Not enough tokens' }, { status: 402 });
		}
		console.error('Error committing play session:', error);
		return Response.json({ error: 'Failed to commit play' }, { status: 500 });
	}

	const result = data?.[0];
	if (!result) return Response.json({ error: 'Failed to commit play' }, { status: 500 });
	return Response.json({
		charged: result.charged,
		balance: result.balance,
		alreadyCommitted: result.already_committed
	});
};
