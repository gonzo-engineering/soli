import { env } from '$env/dynamic/private';
import { isUuid, tokensForPayment } from '@soli/shared/utils';
import { stripe } from '$lib/server/stripe';
import { supabase } from '$lib/server/supabase';
import type { RequestHandler } from '@sveltejs/kit';
import type Stripe from 'stripe';

// Stripe tells us here that a checkout was paid, and we add the tokens to the listener's balance.
// Anyone can send a request to this address, so nothing in it is believed until Stripe's
// signature on the exact body checks out against our webhook secret.
export const POST: RequestHandler = async ({ request }) => {
	const secret = env.STRIPE_WEBHOOK_SECRET;
	if (!secret) {
		console.error('STRIPE_WEBHOOK_SECRET is not set, so no top-up can be credited');
		return Response.json({ error: 'Webhook is not configured' }, { status: 500 });
	}

	const signature = request.headers.get('stripe-signature');
	if (!signature) return Response.json({ error: 'Missing signature' }, { status: 400 });

	let event: Stripe.Event;
	try {
		// The signature covers the raw text, so it must be read before anything parses it
		event = await stripe.webhooks.constructEventAsync(await request.text(), signature, secret);
	} catch (err) {
		// Only the message: the error object also carries the whole request body
		console.error(
			'Stripe webhook signature check failed:',
			err instanceof Error ? err.message.split('\n')[0] : 'unknown error'
		);
		return Response.json({ error: 'Invalid signature' }, { status: 400 });
	}

	// Any other event is fine to ignore: a 2xx tells Stripe it was received
	if (
		event.type !== 'checkout.session.completed' &&
		event.type !== 'checkout.session.async_payment_succeeded'
	) {
		return Response.json({ received: true });
	}

	const session = event.data.object;

	// A completed session isn't necessarily paid (some payment methods settle later, and then
	// send async_payment_succeeded)
	if (session.payment_status !== 'paid') return Response.json({ received: true });

	const userId = session.metadata?.userId;
	if (!isUuid(userId) || session.currency !== 'gbp' || !(session.amount_total ?? 0)) {
		console.error('Paid checkout session can not be credited:', session.id);
		return Response.json({ error: 'Session has no valid user or amount' }, { status: 400 });
	}

	// Crediting is one database step that happens once per session, however often Stripe sends it
	const { data, error } = await supabase.rpc('credit_token_topup', {
		p_session_id: session.id,
		p_user_id: userId,
		p_tokens: tokensForPayment(session.amount_total!)
	});

	if (error) {
		// Stripe retries on a 500, and the session id stops any retry crediting twice
		console.error('Error crediting top-up for session', session.id, error);
		return Response.json({ error: 'Error topping up balance' }, { status: 500 });
	}

	return Response.json({ received: true, alreadyCredited: data?.[0]?.already_credited ?? false });
};
