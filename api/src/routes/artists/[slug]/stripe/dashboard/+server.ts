import { rejectNonArtistMember, requireUser } from '$lib/server/auth';
import { createDashboardUrl } from '$lib/server/stripe-connect';
import { isUuid } from '@soli/shared/utils';
import type { RequestHandler } from '@sveltejs/kit';

// A one-time link into the artist's own Stripe dashboard
export const POST: RequestHandler = async ({ request, params }) => {
	const user = await requireUser(request, { fresh: true });
	if (!isUuid(params.slug)) return Response.json({ error: 'Invalid artist ID' }, { status: 400 });
	const rejection = await rejectNonArtistMember(user.id, params.slug);
	if (rejection) return rejection;

	return Response.json({ url: await createDashboardUrl(params.slug) });
};
