import { TABLES } from '@soli/shared/config';
import { loadTrackForMember } from '$lib/server/tracks';
import { supabase } from '$lib/server/supabase';
import { isUuid } from '@soli/shared/utils';
import { requireUser } from '$lib/server/auth';
import { wrapKey } from '$lib/server/track-keys';
import type { RequestHandler } from '@sveltejs/kit';

// The artist's browser encrypts the audio, pins it, then hands over the key and the CID.
// Only members of the track's artist may do this. The key is wrapped before it is stored.
export const PUT: RequestHandler = async ({ request, params }) => {
	const user = await requireUser(request);
	if (!isUuid(params.slug)) return Response.json({ error: 'Invalid track' }, { status: 400 });

	const { keyHex, cid } = await request.json().catch(() => ({}));
	if (typeof keyHex !== 'string' || !/^[0-9a-f]{32}$/.test(keyHex)) {
		return Response.json({ error: 'keyHex must be 32 hex characters' }, { status: 400 });
	}
	if (typeof cid !== 'string' || !/^[A-Za-z0-9]{10,128}$/.test(cid)) {
		return Response.json({ error: 'Invalid cid' }, { status: 400 });
	}

	const member = await loadTrackForMember(user.id, params.slug);
	if ('response' in member) return member.response;

	const { error: keyError } = await supabase
		.from(TABLES.trackKeys)
		.upsert({ track_id: params.slug, wrapped_key: wrapKey(params.slug, keyHex) });
	if (keyError) {
		console.error('Error saving track key:', keyError);
		return Response.json({ error: 'Failed to save key' }, { status: 500 });
	}

	const { error: cidError } = await supabase
		.from(TABLES.tracks)
		.update({ ipfs_cid: cid })
		.eq('id', params.slug);
	if (cidError) {
		console.error('Error saving track CID:', cidError);
		return Response.json({ error: 'Failed to save track location' }, { status: 500 });
	}

	return Response.json({ success: true });
};
