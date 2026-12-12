import { TABLES } from '@soli/shared/config';
import { supabase } from '$lib/server/supabase';
import { isUuid, requireUser, userIsArtistMember } from '$lib/server/auth';
import { wrapKey } from '$lib/server/track-keys';
import { json, type RequestHandler } from '@sveltejs/kit';

// The artist's browser encrypts the audio, pins it, then hands over the key and the CID.
// Only members of the track's artist may do this. The key is wrapped before it is stored.
export const PUT: RequestHandler = async ({ request, params }) => {
	const user = await requireUser(request);
	if (!isUuid(params.slug)) return json({ error: 'Invalid track' }, { status: 400 });

	const { keyHex, cid } = await request.json().catch(() => ({}));
	if (typeof keyHex !== 'string' || !/^[0-9a-f]{32}$/.test(keyHex)) {
		return json({ error: 'keyHex must be 32 hex characters' }, { status: 400 });
	}
	if (typeof cid !== 'string' || !/^[A-Za-z0-9]{10,128}$/.test(cid)) {
		return json({ error: 'Invalid cid' }, { status: 400 });
	}

	const { data: track, error: trackError } = await supabase
		.from(TABLES.tracks)
		.select('artist_id')
		.eq('id', params.slug)
		.maybeSingle();
	if (trackError) {
		console.error('Error loading track:', trackError);
		return json({ error: 'Failed to load track' }, { status: 500 });
	}
	if (!track) return json({ error: 'Track not found' }, { status: 404 });

	if (!(await userIsArtistMember(user.id, track.artist_id))) {
		return json({ error: 'Not a member of this track’s artist' }, { status: 403 });
	}

	const { error: keyError } = await supabase
		.from(TABLES.trackKeys)
		.upsert({ track_id: params.slug, wrapped_key: wrapKey(params.slug, keyHex) });
	if (keyError) {
		console.error('Error saving track key:', keyError);
		return json({ error: 'Failed to save key' }, { status: 500 });
	}

	const { error: cidError } = await supabase
		.from(TABLES.tracks)
		.update({ ipfs_cid: cid })
		.eq('id', params.slug);
	if (cidError) {
		console.error('Error saving track CID:', cidError);
		return json({ error: 'Failed to save track location' }, { status: 500 });
	}

	return json({ success: true });
};
