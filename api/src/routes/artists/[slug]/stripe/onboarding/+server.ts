import { rejectNonArtistMember, requireUser } from '$lib/server/auth';
import { createOnboardingUrl } from '$lib/server/stripe-connect';
import { isUuid } from '@soli/shared/utils';
import type { RequestHandler } from '@sveltejs/kit';

// Starts (or resumes) setting up payouts. Gives back a one-time Stripe page for the artist to
// fill in. Asks Supabase about the caller every time, as this decides where money will go.
export const POST: RequestHandler = async ({ request, params }) => {
	const user = await requireUser(request, { fresh: true });
	if (!isUuid(params.slug)) return Response.json({ error: 'Invalid artist ID' }, { status: 400 });
	const rejection = await rejectNonArtistMember(user.id, params.slug);
	if (rejection) return rejection;

	return Response.json({ url: await createOnboardingUrl(params.slug, user.email) });
};
