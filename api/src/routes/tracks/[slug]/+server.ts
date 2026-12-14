import { supabase } from '$lib/server/supabase';
import type { RequestHandler } from '@sveltejs/kit';
import { TABLES } from '@soli/shared/config';
import { isUuid, normaliseIsrc } from '@soli/shared/utils';
import { requireUser } from '$lib/server/auth';
import { loadTrackForMember } from '$lib/server/tracks';
import {
	findIsrcOwner,
	INVALID_ISRC_MESSAGE,
	ISRC_TAKEN_MESSAGE,
	UNIQUE_VIOLATION
} from '$lib/server/isrc';

// Edits one of an artist's tracks. Only a member of the track's artist may do this.
// - `title`: can be corrected freely. A typo shouldn't be permanent.
// - `isrc`: can only be added to a track that doesn't have one yet. An ISRC that is already set is
//   never changed here: it identifies the recording, and other things may rely on it.
export const PATCH: RequestHandler = async ({ params, request }) => {
	const user = await requireUser(request);

	if (!isUuid(params.slug)) {
		return Response.json({ error: 'Invalid track ID' }, { status: 400 });
	}

	const body = await request.json().catch(() => null);

	let title: string | undefined;
	if (body?.title !== undefined) {
		if (typeof body.title !== 'string' || !body.title.trim()) {
			return Response.json({ error: 'A track needs a title' }, { status: 400 });
		}
		title = body.title.trim();
	}

	let isrc: string | undefined;
	if (body?.isrc !== undefined) {
		const normalised = typeof body.isrc === 'string' ? normaliseIsrc(body.isrc) : null;
		if (!normalised) return Response.json({ error: INVALID_ISRC_MESSAGE }, { status: 400 });
		isrc = normalised;
	}

	if (title === undefined && isrc === undefined) {
		return Response.json({ error: 'Nothing to update' }, { status: 400 });
	}

	const track = await loadTrackForMember(user.id, params.slug);
	if ('response' in track) return track.response;

	if (isrc !== undefined && track.isrc && track.isrc !== isrc) {
		return Response.json({ error: 'This track already has an ISRC' }, { status: 409 });
	}

	// Sending the ISRC it already has is fine, it just isn't a change
	const addingIsrc = isrc !== undefined && !track.isrc;
	const changes = { ...(title !== undefined && { title }), ...(addingIsrc && { isrc }) };
	if (Object.keys(changes).length === 0) {
		return Response.json({ success: true, isrc: track.isrc });
	}

	const update = supabase.from(TABLES.tracks).update(changes).eq('id', params.slug);
	// `.is('isrc', null)` makes the update do nothing if an ISRC was set in the meantime
	const { data: updated, error: updateError } = await (
		addingIsrc ? update.is('isrc', null) : update
	).select('id');

	if (updateError) {
		if (updateError.code === UNIQUE_VIOLATION) {
			const owner = await findIsrcOwner(isrc!, track.artistId);
			return Response.json(
				{
					error:
						owner.kind === 'own'
							? `This ISRC is already on your track "${owner.title}". Each recording can only be uploaded once.`
							: ISRC_TAKEN_MESSAGE
				},
				{ status: 409 }
			);
		}
		console.error('Error updating track:', updateError);
		return Response.json({ error: 'Failed to save the track' }, { status: 500 });
	}
	if (!updated || updated.length === 0) {
		return addingIsrc
			? Response.json({ error: 'This track already has an ISRC' }, { status: 409 })
			: Response.json({ error: 'Track not found' }, { status: 404 });
	}

	return Response.json({ success: true, title, isrc: addingIsrc ? isrc : track.isrc });
};

// Deletes a track. Only a member of the track's artist may do this. The upload queue uses it to
// clean up a track whose upload failed. A track that has been streamed is refused: deleting it
// would take its play history, and so the artist's earnings records, with it.
export const DELETE: RequestHandler = async ({ params, request }) => {
	const user = await requireUser(request);

	if (!isUuid(params.slug)) {
		return Response.json({ error: 'Invalid track ID' }, { status: 400 });
	}

	const track = await loadTrackForMember(user.id, params.slug);
	if ('response' in track) return track.response;

	const { data: streams, error: streamsError } = await supabase
		.from(TABLES.streams)
		.select('id')
		.eq('track_id', params.slug)
		.limit(1);
	if (streamsError) {
		console.error('Error checking track streams:', streamsError);
		return Response.json({ error: 'Failed to delete track' }, { status: 500 });
	}
	if (streams.length > 0) {
		return Response.json(
			{ error: 'This track has been streamed, so it can’t be deleted' },
			{ status: 409 }
		);
	}

	const { error } = await supabase.from(TABLES.tracks).delete().eq('id', params.slug);

	if (error) {
		console.error('Error deleting track:', error);
		return Response.json({ error: 'Failed to delete track' }, { status: 500 });
	}

	return Response.json({ success: true });
};
