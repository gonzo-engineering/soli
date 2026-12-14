import { supabase } from '$lib/server/supabase';
import type { RequestHandler } from '@sveltejs/kit';
import { TABLES } from '@soli/shared/config';
import { isUuid } from '@soli/shared/utils';
import { requireUser } from '$lib/server/auth';
import { loadReleaseForMember } from '$lib/server/releases';

// Takes a track off a release (the track itself is kept). Only a member of the release's artist
// may do this.
export const DELETE: RequestHandler = async ({ params, request }) => {
	const user = await requireUser(request);
	if (!isUuid(params.slug) || !isUuid(params.trackId)) {
		return Response.json({ error: 'Invalid release or track ID' }, { status: 400 });
	}
	const release = await loadReleaseForMember(user.id, params.slug);
	if ('response' in release) return release.response;

	const { error } = await supabase
		.from(TABLES.releaseTracks)
		.delete()
		.eq('release_id', params.slug)
		.eq('track_id', params.trackId);

	if (error) {
		console.error('Error removing track from release:', error);
		return Response.json({ error: 'Failed to remove track from release' }, { status: 500 });
	}

	return Response.json({ success: true });
};
