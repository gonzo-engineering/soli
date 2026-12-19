import {
	APP_DOMAIN,
	PLATFORM_FEE_PERCENTAGE,
	TOP_UP_MAX_TOKENS,
	TOP_UP_MIN_TOKENS
} from '@soli/shared/config';
import { tokensForPayment } from '@soli/shared/utils';
import { requireUser } from '$lib/server/auth';
import { stripe } from '$lib/server/stripe';
import type { RequestHandler } from '@sveltejs/kit';

// What the listener pays, in pence, for the least and most tokens they can add: the tokens plus
// Soli's cut on top (the same sum the top-up form shows them).
const minPence = Math.round(TOP_UP_MIN_TOKENS * (1 + PLATFORM_FEE_PERCENTAGE));
const maxPence = Math.round(TOP_UP_MAX_TOKENS * (1 + PLATFORM_FEE_PERCENTAGE));

// Starts a Stripe checkout to top up the signed-in listener's balance. Who is being topped up
// comes from their token. Their balance is never sent: the webhook adds to whatever it is by
// then.
export const POST: RequestHandler = async ({ request }) => {
	// Asks Supabase about the token every time (see requireUser), as this starts a payment
	const user = await requireUser(request, { fresh: true });
	const { topUpAmount } = await request.json().catch(() => ({}));

	if (!Number.isInteger(topUpAmount) || topUpAmount < minPence || topUpAmount > maxPence) {
		return Response.json(
			{ error: `Top up amount must be between ${minPence} and ${maxPence} pence` },
			{ status: 400 }
		);
	}

	const session = await stripe.checkout.sessions.create({
		line_items: [
			{
				price_data: {
					currency: 'gbp',
					product_data: {
						name: `${tokensForPayment(topUpAmount)} streaming tokens`,
						images: []
					},
					unit_amount: topUpAmount
				},
				quantity: 1
			}
		],
		mode: 'payment',
		metadata: { userId: user.id },
		success_url: APP_DOMAIN,
		cancel_url: APP_DOMAIN
	});

	return Response.json({ url: session.url });
};
