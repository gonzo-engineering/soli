import type { RequestHandler } from '@sveltejs/kit';
import { supabase } from '$lib/server/supabase';
import { TABLES } from '@soli/shared/config';
import { isUuid } from '@soli/shared/utils';
import { requireUser } from '$lib/server/auth';
import { loadReleaseForMember } from '$lib/server/releases';
import { loadTrackForMember } from '$lib/server/tracks';

// Adds a track to a release. The caller must belong to the artist of both.
export const PATCH: RequestHandler = async ({ request }) => {
	const user = await requireUser(request);
	const { releaseId, trackId, trackNumber } = await request.json().catch(() => ({}));

	const number = Number(trackNumber);
	if (!isUuid(releaseId) || !isUuid(trackId) || !Number.isInteger(number) || number < 1) {
		return Response.json(
			{ error: 'Missing or invalid release, track or track number' },
			{ status: 400 }
		);
	}

	const release = await loadReleaseForMember(user.id, releaseId);
	if ('response' in release) return release.response;
	const track = await loadTrackForMember(user.id, trackId);
	if ('response' in track) return track.response;

	const { error } = await supabase.from(TABLES.releaseTracks).insert({
		release_id: releaseId,
		track_id: trackId,
		track_number: number
	});

	if (error) {
		console.error('Error inserting track into release:', error);
		return Response.json({ error: 'Failed to add track to release' }, { status: 500 });
	}

	return Response.json({ success: true });
};
