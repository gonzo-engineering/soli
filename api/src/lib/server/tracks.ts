import { TABLES, TRACK_UPLOAD_MAX_BYTES } from '@soli/shared/config';
import { normaliseIsrc } from '@soli/shared/utils';
import { userIsArtistMember } from './auth';
import { findIsrcOwner, INVALID_ISRC_MESSAGE, ISRC_TAKEN_MESSAGE, UNIQUE_VIOLATION } from './isrc';
import { supabase } from './supabase';

export type NewTrackFields = {
	artistId: string;
	title: string;
	durationSeconds?: number;
	fileSize?: number;
	isrc?: string;
};

// Checks the fields for a new track and inserts its row. The row exists before the audio does,
// so callers must delete it again if the upload then fails.
export const createTrackRow = async ({
	artistId,
	title,
	durationSeconds,
	fileSize,
	isrc
}: NewTrackFields): Promise<{ trackId: string } | { response: Response }> => {
	// Cheap early rejection before any row is created
	if (typeof fileSize === 'number' && fileSize > TRACK_UPLOAD_MAX_BYTES) {
		const limitMb = Math.round(TRACK_UPLOAD_MAX_BYTES / 1024 / 1024);
		return {
			response: Response.json(
				{ error: `Track is too large (limit is ${limitMb} MB)` },
				{ status: 413 }
			)
		};
	}

	// Optional. Blank means none; anything else must be a valid ISRC.
	let normalisedIsrc: string | null = null;
	if (typeof isrc === 'string' && isrc.trim() !== '') {
		normalisedIsrc = normaliseIsrc(isrc);
		if (!normalisedIsrc) {
			return { response: Response.json({ error: INVALID_ISRC_MESSAGE }, { status: 400 }) };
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
		.select('id')
		.single();

	if (insertError) {
		// The ISRC is already on a track
		if (insertError.code === UNIQUE_VIOLATION && normalisedIsrc) {
			const owner = await findIsrcOwner(normalisedIsrc, artistId);

			// Only describe the track if it's the uploader's own, never another artist's
			if (owner.kind === 'own') {
				return {
					response: Response.json(
						{
							error: `You've already uploaded "${owner.title}" with this ISRC. Add that track to your release instead of uploading it again.`,
							existingTrackId: owner.trackId
						},
						{ status: 409 }
					)
				};
			}
			return { response: Response.json({ error: ISRC_TAKEN_MESSAGE }, { status: 409 }) };
		}
		return {
			response: Response.json(
				{ error: 'Failed to create track', detail: insertError.message },
				{ status: 500 }
			)
		};
	}

	return { trackId: data.id };
};

// For routes where an artist's member acts on one of its tracks: loads the track and checks the
// caller belongs to its artist. Returns the artist id and the track's current ISRC (if it has
// one), or a response to send straight back.
export const loadTrackForMember = async (
	userId: string,
	trackId: string
): Promise<{ artistId: string; isrc: string | null } | { response: Response }> => {
	const { data: track, error } = await supabase
		.from(TABLES.tracks)
		.select('artist_id, isrc')
		.eq('id', trackId)
		.maybeSingle();
	if (error) {
		console.error('Error loading track:', error);
		return { response: Response.json({ error: 'Failed to load track' }, { status: 500 }) };
	}
	if (!track) return { response: Response.json({ error: 'Track not found' }, { status: 404 }) };
	if (!(await userIsArtistMember(userId, track.artist_id))) {
		return {
			response: Response.json({ error: 'Not a member of this track’s artist' }, { status: 403 })
		};
	}
	return { artistId: track.artist_id, isrc: track.isrc };
};
