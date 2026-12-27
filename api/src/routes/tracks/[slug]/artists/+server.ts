import { supabase } from '$lib/server/supabase';
import type { RequestHandler } from '@sveltejs/kit';
import { TABLES, TRACK_ARTIST_ROLES } from '@soli/shared/config';
import type { TrackArtistRole } from '@soli/shared/types';
import { isUuid } from '@soli/shared/utils';
import { requireUser } from '$lib/server/auth';
import { loadTrackForMember } from '$lib/server/tracks';
import { CHECK_VIOLATION, FOREIGN_KEY_VIOLATION } from '$lib/server/track-artists';
import { UNIQUE_VIOLATION } from '$lib/server/isrc';

export const GET: RequestHandler = async ({ params, request }) => {
	const user = await requireUser(request);
	if (!isUuid(params.slug)) {
		return Response.json({ error: 'Invalid track ID' }, { status: 400 });
	}
	const track = await loadTrackForMember(user.id, params.slug);
	if ('response' in track) return track.response;

	const { data, error } = await supabase
		.from(TABLES.trackArtists)
		.select(
			'artist_id, role, status, created_at, artist:artists!track_artists_artist_id_fkey(id, name)'
		)
		.eq('track_id', params.slug)
		.order('created_at');
	if (error) {
		console.error('Error loading track credits:', error);
		return Response.json({ error: 'Failed to load credits' }, { status: 500 });
	}
	return Response.json(data);
};

export const POST: RequestHandler = async ({ params, request }) => {
	const user = await requireUser(request);
	if (!isUuid(params.slug)) {
		return Response.json({ error: 'Invalid track ID' }, { status: 400 });
	}

	const body = await request.json().catch(() => null);
	if (!isUuid(body?.artistId)) {
		return Response.json({ error: 'Missing artistId' }, { status: 400 });
	}
	const role: TrackArtistRole = body.role ?? 'featured';
	if (!TRACK_ARTIST_ROLES.includes(role)) {
		return Response.json({ error: 'Unknown role' }, { status: 400 });
	}

	const track = await loadTrackForMember(user.id, params.slug);
	if ('response' in track) return track.response;

	const { error } = await supabase
		.from(TABLES.trackArtists)
		.insert({ track_id: params.slug, artist_id: body.artistId, role });

	if (error) {
		if (error.code === FOREIGN_KEY_VIOLATION) {
			return Response.json({ error: 'Artist not found' }, { status: 404 });
		}
		if (error.code === CHECK_VIOLATION) {
			return Response.json(
				{ error: 'A track’s own artist is already credited on it' },
				{ status: 400 }
			);
		}
		if (error.code === UNIQUE_VIOLATION) {
			return Response.json(
				{ error: 'This artist is already credited on this track' },
				{ status: 409 }
			);
		}
		console.error('Error adding track credit:', error);
		return Response.json({ error: 'Failed to add the credit' }, { status: 500 });
	}

	return Response.json({ success: true }, { status: 201 });
};
