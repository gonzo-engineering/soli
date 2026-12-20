import Stripe from 'stripe';
import { STRIPE_SECRET_KEY } from '$env/static/private';
import { STRIPE_API_VERSION } from '@soli/shared/config';

// Live keys behave differently in a few places (e.g. Stripe won't send people back to localhost)
export const stripeIsLive = STRIPE_SECRET_KEY.includes('_live_');

export const stripe = new Stripe(STRIPE_SECRET_KEY, {
	apiVersion: STRIPE_API_VERSION
});
