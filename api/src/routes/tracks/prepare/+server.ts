import { isUuid } from '@soli/shared/utils';
import { requireUser, userIsArtistMember } from '$lib/server/auth';
import { createTrackRow } from '$lib/server/tracks';
import type { RequestHandler } from '@sveltejs/kit';

// Step one of an encrypted upload: creates the track row. The audio never passes through
// Soli unencrypted. The artist's browser encrypts it, pins the ciphertext (see pin-url), then
// sends the key and CID (PUT /tracks/[slug]/key).
export const POST: RequestHandler = async ({ request }) => {
	const user = await requireUser(request);
	const { artistId, title, durationSeconds, fileSize, isrc } = await request
		.json()
		.catch(() => ({}));

	if (!isUuid(artistId) || typeof title !== 'string' || !title.trim()) {
		return Response.json({ error: 'Missing required fields' }, { status: 400 });
	}
	if (!(await userIsArtistMember(user.id, artistId))) {
		return Response.json({ error: 'Not a member of this artist' }, { status: 403 });
	}

	const created = await createTrackRow({
		artistId,
		title: title.trim(),
		durationSeconds: typeof durationSeconds === 'number' ? durationSeconds : undefined,
		fileSize: typeof fileSize === 'number' ? fileSize : undefined,
		isrc: typeof isrc === 'string' ? isrc : undefined
	});
	if ('response' in created) return created.response;

	return Response.json({ trackId: created.trackId });
};
