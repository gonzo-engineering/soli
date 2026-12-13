import { TABLES } from '@soli/shared/config';
import { supabase } from '$lib/server/supabase';
import { isUuid } from '@soli/shared/utils';
import { requireUser } from '$lib/server/auth';
import { unwrapKey } from '$lib/server/track-keys';
import type { RequestHandler } from '@sveltejs/kit';

// A session's key stops being served after this, so old sessions can't be hoarded.
const KEY_SESSION_TTL_MS = 3 * 60 * 60 * 1000;

// The HLS key URL baked into every encrypted playlist. Needs the listener's token AND a
// play session for this exact track. Repeat fetches for one session (seeking, reloads)
// are fine: the charge happens once, on commit.
export const GET: RequestHandler = async ({ request, params }) => {
	const user = await requireUser(request);
	const sessionId = request.headers.get('x-play-session');
	if (!isUuid(params.trackId) || !isUuid(sessionId)) {
		return Response.json({ error: 'Missing track or play session' }, { status: 400 });
	}

	const { data: session, error: sessionError } = await supabase
		.from(TABLES.playSessions)
		.select('started_at')
		.eq('id', sessionId)
		.eq('user_id', user.id)
		.eq('track_id', params.trackId)
		.maybeSingle();

	if (sessionError) {
		console.error('Error loading play session:', sessionError);
		return Response.json({ error: 'Failed to check play session' }, { status: 500 });
	}
	if (!session) return Response.json({ error: 'No matching play session' }, { status: 403 });
	if (Date.now() - new Date(session.started_at).getTime() > KEY_SESSION_TTL_MS) {
		return Response.json({ error: 'Play session expired' }, { status: 403 });
	}

	const { data: row, error: keyError } = await supabase
		.from(TABLES.trackKeys)
		.select('wrapped_key')
		.eq('track_id', params.trackId)
		.maybeSingle();

	if (keyError) {
		console.error('Error loading track key:', keyError);
		return Response.json({ error: 'Failed to load key' }, { status: 500 });
	}
	if (!row) return Response.json({ error: 'Track has no key' }, { status: 404 });

	try {
		const key = unwrapKey(params.trackId, row.wrapped_key);
		return new Response(new Uint8Array(key), {
			headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' }
		});
	} catch (err) {
		console.error('Error unwrapping track key:', err);
		return Response.json({ error: 'Failed to load key' }, { status: 500 });
	}
};
