import { supabase } from '$lib/server/supabase';
import type { RequestHandler } from '@sveltejs/kit';
import { TABLES, TRACK_ARTIST_STATUSES } from '@soli/shared/config';
import { isUuid } from '@soli/shared/utils';
import { rejectNonArtistMember, requireUser } from '$lib/server/auth';

export const GET: RequestHandler = async ({ params, request, url }) => {
	const user = await requireUser(request);
	if (!isUuid(params.slug)) {
		return Response.json({ error: 'Invalid artist ID' }, { status: 400 });
	}
	const rejection = await rejectNonArtistMember(user.id, params.slug);
	if (rejection) return rejection;

	const status = url.searchParams.get('status');
	if (status !== null && !TRACK_ARTIST_STATUSES.some((known) => known === status)) {
		return Response.json({ error: 'Unknown status' }, { status: 400 });
	}

	const query = supabase
		.from(TABLES.trackArtists)
		.select(
			'track_id, role, status, created_at, track:tracks!track_artists_track_id_fkey(id, title, artist:artists!tracks_artist_id_fkey(id, name))'
		)
		.eq('artist_id', params.slug)
		.order('created_at', { ascending: false });
	const { data, error } = await (status ? query.eq('status', status) : query);

	if (error) {
		console.error('Error loading credits for artist:', error);
		return Response.json({ error: 'Failed to load credits' }, { status: 500 });
	}
	return Response.json(data);
};
