import { supabase } from '$lib/server/supabase';
import { json, type RequestHandler } from '@sveltejs/kit';
import { TABLES, TRACK_UPLOAD_MAX_BYTES } from '@soli/shared/config';
import { normaliseIsrc } from '@soli/shared/utils';

export const POST: RequestHandler = async ({ request }) => {
	const { artistId, title, durationSeconds, fileSize, isrc } = await request.json();

	if (!artistId || !title) {
		return json({ error: 'Missing required fields' }, { status: 400 });
	}

	// Cheap early rejection before any row is created. The bucket enforces the same limit,
	// and /tracks/[slug]/finalize checks the file that actually arrived.
	if (typeof fileSize === 'number' && fileSize > TRACK_UPLOAD_MAX_BYTES) {
		const limitMb = Math.round(TRACK_UPLOAD_MAX_BYTES / 1024 / 1024);
		return json({ error: `Track is too large (limit is ${limitMb} MB)` }, { status: 413 });
	}

	// Optional. Blank means none; anything else must be a valid ISRC.
	let normalisedIsrc: string | null = null;
	if (typeof isrc === 'string' && isrc.trim() !== '') {
		normalisedIsrc = normaliseIsrc(isrc);
		if (!normalisedIsrc) {
			return json({ error: 'ISRC is not valid (expected e.g. GB-ABC-24-00123)' }, { status: 400 });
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
		// 23505: unique violation, i.e. this ISRC is already on a track
		if (insertError.code === '23505' && normalisedIsrc) {
			const { data: existing } = await supabase
				.from(TABLES.tracks)
				.select('id, title, artist_id')
				.eq('isrc', normalisedIsrc)
				.maybeSingle();

			// Only describe the track if it's the uploader's own, never another artist's
			if (existing && existing.artist_id === artistId) {
				return json(
					{
						error: `You've already uploaded "${existing.title}" with this ISRC. Add that track to your release instead of uploading it again.`,
						existingTrackId: existing.id
					},
					{ status: 409 }
				);
			}
			return json(
				{
					error:
						'This ISRC is already registered on Soli. Contact us if you think that is a mistake.'
				},
				{ status: 409 }
			);
		}
		return json({ error: 'Failed to create track', detail: insertError.message }, { status: 500 });
	}

	const fileName = `${data.id}.mp3`;
	const { data: uploadData, error: urlError } = await supabase.storage
		.from('tracks')
		.createSignedUploadUrl(fileName);

	if (urlError) {
		await supabase.from(TABLES.tracks).delete().eq('id', data.id);
		return json(
			{ error: 'Failed to create upload URL', detail: urlError.message },
			{ status: 500 }
		);
	}

	return json({ token: uploadData.token, fileName, trackId: data.id });
};
