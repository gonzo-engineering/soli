import { supabase } from '#lib/server/supabase.js';
import { json, type RequestHandler } from '@sveltejs/kit';
import { TABLES } from '@soli/shared/config';
import { isUuid, normaliseIsrc } from '@soli/shared/utils';
import {
	findIsrcOwner,
	INVALID_ISRC_MESSAGE,
	ISRC_TAKEN_MESSAGE,
	UNIQUE_VIOLATION
} from '#lib/server/isrc.js';

// Adds an ISRC to a track that doesn't have one yet. An ISRC that is already set is never
// changed here: it identifies the recording, and other things may rely on it.
export const PATCH: RequestHandler = async ({ params, request }) => {
	if (!isUuid(params.slug)) {
		return json({ error: 'Invalid track ID' }, { status: 400 });
	}

	const body = await request.json().catch(() => null);
	const isrc = typeof body?.isrc === 'string' ? normaliseIsrc(body.isrc) : null;
	if (!isrc) return json({ error: INVALID_ISRC_MESSAGE }, { status: 400 });

	const { data: track, error: readError } = await supabase
		.from(TABLES.tracks)
		.select('id, artist_id, isrc')
		.eq('id', params.slug)
		.maybeSingle();

	if (readError) {
		console.error('Error reading track:', readError);
		return json({ error: 'Failed to read the track' }, { status: 500 });
	}
	if (!track) return json({ error: 'Track not found' }, { status: 404 });
	if (track.isrc === isrc) return json({ success: true, isrc });
	if (track.isrc) return json({ error: 'This track already has an ISRC' }, { status: 409 });

	// `.is('isrc', null)` makes this do nothing if an ISRC was set in the meantime
	const { data: updated, error: updateError } = await supabase
		.from(TABLES.tracks)
		.update({ isrc })
		.eq('id', params.slug)
		.is('isrc', null)
		.select('id');

	if (updateError) {
		if (updateError.code === UNIQUE_VIOLATION) {
			const owner = await findIsrcOwner(isrc, track.artist_id);
			return json(
				{
					error:
						owner.kind === 'own'
							? `This ISRC is already on your track "${owner.title}". Each recording can only be uploaded once.`
							: ISRC_TAKEN_MESSAGE
				},
				{ status: 409 }
			);
		}
		console.error('Error adding ISRC to track:', updateError);
		return json({ error: 'Failed to save the ISRC' }, { status: 500 });
	}
	if (!updated || updated.length === 0) {
		return json({ error: 'This track already has an ISRC' }, { status: 409 });
	}

	return json({ success: true, isrc });
};

export const DELETE: RequestHandler = async ({ params }) => {
	const { error } = await supabase.from(TABLES.tracks).delete().eq('id', params.slug);

	if (error) {
		console.error('Error deleting track:', error);
		return json({ error: 'Failed to delete track' }, { status: 500 });
	}

	return json({ success: true });
};
