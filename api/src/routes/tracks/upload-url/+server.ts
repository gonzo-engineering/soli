import { supabase } from '$lib/server/supabase';
import type { RequestHandler } from '@sveltejs/kit';
import { STORAGE_BUCKETS, TABLES, TRACK_UPLOAD_MAX_BYTES } from '@soli/shared/config';
import { normaliseIsrc } from '@soli/shared/utils';
import {
	findIsrcOwner,
	INVALID_ISRC_MESSAGE,
	ISRC_TAKEN_MESSAGE,
	UNIQUE_VIOLATION
} from '$lib/server/isrc';

export const POST: RequestHandler = async ({ request }) => {
	const { artistId, title, durationSeconds, fileSize, isrc } = await request.json();

	if (!artistId || !title) {
		return Response.json({ error: 'Missing required fields' }, { status: 400 });
	}

	// Cheap early rejection before any row is created. The bucket enforces the same limit,
	// and /tracks/[slug]/finalize checks the file that actually arrived.
	if (typeof fileSize === 'number' && fileSize > TRACK_UPLOAD_MAX_BYTES) {
		const limitMb = Math.round(TRACK_UPLOAD_MAX_BYTES / 1024 / 1024);
		return Response.json({ error: `Track is too large (limit is ${limitMb} MB)` }, { status: 413 });
	}

	// Optional. Blank means none; anything else must be a valid ISRC.
	let normalisedIsrc: string | null = null;
	if (typeof isrc === 'string' && isrc.trim() !== '') {
		normalisedIsrc = normaliseIsrc(isrc);
		if (!normalisedIsrc) {
			return Response.json({ error: INVALID_ISRC_MESSAGE }, { status: 400 });
		}
	}

	const { error: insertError, data } = await supabase
		.from(TABLES.tracks)
		.insert({
			title,
			artist_id: artistId,
			duration_seconds: durationSeconds ?? 0,
			// Only sent when given, so uploads without an ISRC never touch the column
			...(normalisedIsrc && { isrc: normalisedIsrc })
		})
		.select()
		.single();

	if (insertError) {
		// The ISRC is already on a track
		if (insertError.code === UNIQUE_VIOLATION && normalisedIsrc) {
			const owner = await findIsrcOwner(normalisedIsrc, artistId);

			// Only describe the track if it's the uploader's own, never another artist's
			if (owner.kind === 'own') {
				return Response.json(
					{
						error: `You've already uploaded "${owner.title}" with this ISRC. Add that track to your release instead of uploading it again.`,
						existingTrackId: owner.trackId
					},
					{ status: 409 }
				);
			}
			return Response.json({ error: ISRC_TAKEN_MESSAGE }, { status: 409 });
		}
		return Response.json(
			{ error: 'Failed to create track', detail: insertError.message },
			{ status: 500 }
		);
	}

	const fileName = `${data.id}.mp3`;
	const { data: uploadData, error: urlError } = await supabase.storage
		.from(STORAGE_BUCKETS.tracks)
		.createSignedUploadUrl(fileName);

	if (urlError) {
		await supabase.from(TABLES.tracks).delete().eq('id', data.id);
		return Response.json(
			{ error: 'Failed to create upload URL', detail: urlError.message },
			{ status: 500 }
		);
	}

	return Response.json({ token: uploadData.token, fileName, trackId: data.id });
};
