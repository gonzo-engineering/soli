import { rejectNonArtistMember, requireUser } from '$lib/server/auth';
import { createOnboardingUrl } from '$lib/server/stripe-connect';
import { DEFAULT_PAYOUT_COUNTRY, ENABLED_PAYOUT_COUNTRY_CODES } from '@soli/shared/config';
import { isUuid } from '@soli/shared/utils';
import type { RequestHandler } from '@sveltejs/kit';

// Starts (or resumes) setting up payouts. Gives back a one-time Stripe page for the artist to
// fill in. Asks Supabase about the caller every time, as this decides where money will go.
export const POST: RequestHandler = async ({ request, params }) => {
	const user = await requireUser(request, { fresh: true });
	if (!isUuid(params.slug)) return Response.json({ error: 'Invalid artist ID' }, { status: 400 });
	const rejection = await rejectNonArtistMember(user.id, params.slug);
	if (rejection) return rejection;

	// Where the artist is based. Only used when their Stripe account is first created.
	const body = await request.json().catch(() => null);
	const country = String(body?.country ?? DEFAULT_PAYOUT_COUNTRY).toUpperCase();
	if (!ENABLED_PAYOUT_COUNTRY_CODES.includes(country)) {
		return Response.json(
			{ error: "Payouts aren't available in that country yet" },
			{ status: 400 }
		);
	}

	return Response.json({ url: await createOnboardingUrl(params.slug, user.email, country) });
};
