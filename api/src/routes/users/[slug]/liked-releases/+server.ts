import { TABLES } from '@soli/shared/config';
import type { ReleaseHydrated } from '@soli/shared/types';
import { supabase } from '$lib/server/supabase';
import type { RequestHandler } from './$types';

// Postgres foreign-key violation: the user or release doesn't exist
const FOREIGN_KEY_VIOLATION = '23503';

/** The user's liked releases, most recently liked first. */
export const GET: RequestHandler = async ({ params }) => {
	const { data: likes, error: likesError } = await supabase
		.from(TABLES.likedReleases)
		.select('release_id')
		.eq('user_id', params.slug)
		.order('created_at', { ascending: false });

	if (likesError) {
		console.error('Error fetching liked releases:', likesError);
		return Response.json({ error: 'Failed to fetch liked releases' }, { status: 500 });
	}

	const releaseIds = likes.map((like) => like.release_id as string);
	if (releaseIds.length === 0) return Response.json([]);

	const { data: releases, error: releasesError } = await supabase
		.from(TABLES.releasesRich)
		.select('*')
		.in('id', releaseIds);

	if (releasesError) {
		console.error('Error fetching liked release details:', releasesError);
		return Response.json({ error: 'Failed to fetch liked release details' }, { status: 500 });
	}

	// `.in()` doesn't preserve order, so restore "most recently liked first"
	const releasesById = new Map((releases as ReleaseHydrated[]).map((r) => [r.id, r]));
	return Response.json(releaseIds.map((id) => releasesById.get(id)).filter(Boolean));
};

export const POST: RequestHandler = async ({ params, request }) => {
	const { releaseId } = await request.json();

	if (!releaseId) {
		return Response.json({ error: 'Missing release ID' }, { status: 400 });
	}

	// Liking twice is a no-op rather than an error
	const { error } = await supabase
		.from(TABLES.likedReleases)
		.upsert(
			{ user_id: params.slug, release_id: releaseId },
			{ onConflict: 'user_id,release_id', ignoreDuplicates: true }
		);

	if (error) {
		console.error('Error liking release:', error);
		if (error.code === FOREIGN_KEY_VIOLATION) {
			return Response.json({ error: 'Release or user not found' }, { status: 404 });
		}
		return Response.json({ error: 'Failed to like release' }, { status: 500 });
	}

	return Response.json({ success: true });
};

export const DELETE: RequestHandler = async ({ params, request }) => {
	const { releaseId } = await request.json();

	if (!releaseId) {
		return Response.json({ error: 'Missing release ID' }, { status: 400 });
	}

	const { error } = await supabase
		.from(TABLES.likedReleases)
		.delete()
		.eq('user_id', params.slug)
		.eq('release_id', releaseId);

	if (error) {
		console.error('Error unliking release:', error);
		return Response.json({ error: 'Failed to unlike release' }, { status: 500 });
	}

	return Response.json({ success: true });
};
