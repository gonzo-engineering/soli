import { command, query } from '$app/server';
import { createAuthedApi } from '$lib/server/api';
import * as z from 'zod';

export const getStripeStatus = query(z.string(), async (artistId) => {
	return createAuthedApi().artistStripeStatus(artistId);
});

// Both give back a one-time Stripe address for the browser to go to
export const startStripeOnboarding = command(
	z.object({ artistId: z.string(), country: z.string().optional() }),
	async ({ artistId, country }) => {
		return (await createAuthedApi().startStripeOnboarding(artistId, country)).url;
	}
);

export const openStripeDashboard = command(z.string(), async (artistId) => {
	return (await createAuthedApi().openStripeDashboard(artistId)).url;
});
