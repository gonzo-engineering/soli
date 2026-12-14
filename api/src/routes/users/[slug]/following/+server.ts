import { TABLES } from '@soli/shared/config';
import { supabase } from '$lib/server/supabase';
import { isUuid } from '@soli/shared/utils';
import { requireSelf } from '$lib/server/auth';
import type { RequestHandler } from '@sveltejs/kit';

// Who a listener follows is theirs alone to read and change.
export const GET: RequestHandler = async ({ request, params }) => {
	const { id: userId } = await requireSelf(request, params.slug);

	const { data, error } = await supabase
		.from(TABLES.followedArtists)
		.select('artist_id')
		.eq('user_id', userId);

	if (error) {
		console.error('Error fetching user following data:', error);
		return Response.json({ error: 'Failed to fetch user following data' }, { status: 500 });
	}

	return Response.json(data.map((item) => item.artist_id));
};

export const POST: RequestHandler = async ({ params, request }) => {
	const { id: userId } = await requireSelf(request, params.slug);

	const { artistId } = await request.json().catch(() => ({}));

	if (!isUuid(artistId)) {
		return Response.json({ error: 'Missing artist ID' }, { status: 400 });
	}

	const { error } = await supabase
		.from(TABLES.followedArtists)
		.insert({ user_id: userId, artist_id: artistId });

	if (error) {
		console.error('Error following artist:', error);
		return Response.json({ error: 'Failed to follow artist' }, { status: 500 });
	}

	return Response.json({ success: true });
};

export const DELETE: RequestHandler = async ({ params, request }) => {
	const { id: userId } = await requireSelf(request, params.slug);

	const { artistId } = await request.json().catch(() => ({}));

	if (!isUuid(artistId)) {
		return Response.json({ error: 'Missing artist ID' }, { status: 400 });
	}

	const { error } = await supabase
		.from(TABLES.followedArtists)
		.delete()
		.eq('user_id', userId)
		.eq('artist_id', artistId);

	if (error) {
		console.error('Error unfollowing artist:', error);
		return Response.json({ error: 'Failed to unfollow artist' }, { status: 500 });
	}

	return Response.json({ success: true });
};
