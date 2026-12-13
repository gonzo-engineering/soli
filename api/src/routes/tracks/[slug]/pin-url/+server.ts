import { TRACK_UPLOAD_MAX_BYTES } from '@soli/shared/config';
import { isUuid } from '@soli/shared/utils';
import { requireUser } from '$lib/server/auth';
import { pinata } from '$lib/server/pinata';
import { loadTrackForMember } from '$lib/server/tracks';
import type { RequestHandler } from '@sveltejs/kit';

// How long the artist's browser has to start the upload, in seconds
const SIGNED_URL_TTL_SECONDS = 10 * 60;
// Encryption adds under 16 bytes a segment, plus the playlist and ID3 tags. A megabyte is ample.
const MAX_PINNED_BYTES = TRACK_UPLOAD_MAX_BYTES + 1024 * 1024;

// A one-time Pinata upload URL for this track's encrypted files, so the browser can send them
// straight to IPFS without Pinata's credentials, and without passing through our API (which
// couldn't take a whole track in one request anyway).
export const POST: RequestHandler = async ({ request, params }) => {
	const user = await requireUser(request);
	if (!isUuid(params.slug)) return Response.json({ error: 'Invalid track' }, { status: 400 });

	const member = await loadTrackForMember(user.id, params.slug);
	if ('response' in member) return member.response;

	try {
		const url = await pinata.upload.public.createSignedURL({
			expires: SIGNED_URL_TTL_SECONDS,
			maxFileSize: MAX_PINNED_BYTES,
			forDirectory: true,
			name: `track-${params.slug}`
		});
		return Response.json({ url });
	} catch (err) {
		console.error('Error creating Pinata upload URL:', err);
		return Response.json({ error: 'Failed to create upload URL' }, { status: 500 });
	}
};
