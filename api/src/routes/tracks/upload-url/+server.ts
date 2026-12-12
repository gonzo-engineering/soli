import { supabase } from '$lib/server/supabase';
import { createTrackRow } from '$lib/server/tracks';
import type { RequestHandler } from '@sveltejs/kit';
import { STORAGE_BUCKETS, TABLES } from '@soli/shared/config';

export const POST: RequestHandler = async ({ request }) => {
	const { artistId, title, durationSeconds, fileSize, isrc } = await request.json();

	if (!artistId || !title) {
		return Response.json({ error: 'Missing required fields' }, { status: 400 });
	}

	const created = await createTrackRow({ artistId, title, durationSeconds, fileSize, isrc });
	if ('response' in created) return created.response;

	const fileName = `${created.trackId}.mp3`;
	const { data: uploadData, error: urlError } = await supabase.storage
		.from(STORAGE_BUCKETS.tracks)
		.createSignedUploadUrl(fileName);

	if (urlError) {
		await supabase.from(TABLES.tracks).delete().eq('id', created.trackId);
		return Response.json(
			{ error: 'Failed to create upload URL', detail: urlError.message },
			{ status: 500 }
		);
	}

	return Response.json({ token: uploadData.token, fileName, trackId: created.trackId });
};
