import { supabase } from '$lib/server/supabase';
import type { RequestHandler } from '@sveltejs/kit';
import { TABLES } from '@soli/shared/config';
import { isUuid } from '@soli/shared/utils';
import { requireUser } from '$lib/server/auth';
import { loadTrackForMember } from '$lib/server/tracks';
import { loadCreditForCreditedMember } from '$lib/server/track-artists';

export const PATCH: RequestHandler = async ({ params, request }) => {
	const user = await requireUser(request);
	if (!isUuid(params.slug) || !isUuid(params.artistId)) {
		return Response.json({ error: 'Invalid track or artist ID' }, { status: 400 });
	}

	const body = await request.json().catch(() => null);
	if (body?.status !== 'accepted' && body?.status !== 'declined') {
		return Response.json({ error: 'Status must be accepted or declined' }, { status: 400 });
	}

	const credit = await loadCreditForCreditedMember(user.id, params.slug, params.artistId);
	if ('response' in credit) return credit.response;

	if (credit.status !== body.status) {
		const { error } = await supabase
			.from(TABLES.trackArtists)
			.update({ status: body.status })
			.eq('track_id', params.slug)
			.eq('artist_id', params.artistId);
		if (error) {
			console.error('Error answering track credit:', error);
			return Response.json({ error: 'Failed to save your answer' }, { status: 500 });
		}
	}

	return Response.json({ success: true, status: body.status });
};

export const DELETE: RequestHandler = async ({ params, request }) => {
	const user = await requireUser(request);
	if (!isUuid(params.slug) || !isUuid(params.artistId)) {
		return Response.json({ error: 'Invalid track or artist ID' }, { status: 400 });
	}

	const track = await loadTrackForMember(user.id, params.slug);
	if ('response' in track) return track.response;

	const { data: removed, error } = await supabase
		.from(TABLES.trackArtists)
		.delete()
		.eq('track_id', params.slug)
		.eq('artist_id', params.artistId)
		.neq('status', 'declined')
		.select('artist_id');
	if (error) {
		console.error('Error removing track credit:', error);
		return Response.json({ error: 'Failed to remove the credit' }, { status: 500 });
	}
	if (removed.length > 0) return Response.json({ success: true });

	// Nothing was removed: either there's no such credit, or it was declined
	const { data: existing, error: lookupError } = await supabase
		.from(TABLES.trackArtists)
		.select('status')
		.eq('track_id', params.slug)
		.eq('artist_id', params.artistId)
		.maybeSingle();
	if (lookupError) {
		console.error('Error checking track credit:', lookupError);
		return Response.json({ error: 'Failed to remove the credit' }, { status: 500 });
	}
	return existing
		? Response.json(
				{ error: 'This artist declined the credit, so it is kept on record' },
				{ status: 409 }
			)
		: Response.json({ error: 'Credit not found' }, { status: 404 });
};
