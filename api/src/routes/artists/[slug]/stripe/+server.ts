import { rejectNonArtistMember, requireUser } from '$lib/server/auth';
import { getStripeConnectStatus } from '$lib/server/stripe-connect';
import { isUuid } from '@soli/shared/utils';
import type { RequestHandler } from '@sveltejs/kit';

// Where the artist stands with getting paid. Only for members of the artist, and never cached.
export const GET: RequestHandler = async ({ request, params }) => {
	const user = await requireUser(request);
	if (!isUuid(params.slug)) return Response.json({ error: 'Invalid artist ID' }, { status: 400 });
	const rejection = await rejectNonArtistMember(user.id, params.slug);
	if (rejection) return rejection;

	return Response.json(await getStripeConnectStatus(params.slug), {
		headers: { 'Cache-Control': 'private, no-store' }
	});
};
