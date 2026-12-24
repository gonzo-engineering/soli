import Stripe from 'stripe';
import { DASHBOARD_DOMAIN, DEFAULT_PAYOUT_COUNTRY, TABLES } from '@soli/shared/config';
import type { StripeConnectStatus } from '@soli/shared/types';
import { error } from '@sveltejs/kit';
import { DASHBOARD_BASE } from './config';
import { stripe, stripeIsLive } from './stripe';
import { supabase } from './supabase';

// Where Stripe sends the artist back to. Fixed here and never read from the request, so the
// onboarding link can't be used to land an artist on someone else's page.
//
// Stripe only accepts https addresses with a live key, never localhost. So a dashboard running
// locally against live Stripe sends the artist back to the real dashboard instead.
const returnBase =
	!DASHBOARD_BASE.startsWith('https://') && stripeIsLive ? DASHBOARD_DOMAIN : DASHBOARD_BASE;
const dashboardUrl = (artistId: string, outcome: 'return' | 'refresh') =>
	`${returnBase}/?stripe=${outcome}&artist=${artistId}`;

// Stripe's answer for an account that isn't one of ours: it's gone, or it's a standalone account
// that was never connected to Soli (an artist pasting in their own account id, say).
const isNotOurAccount = (err: unknown) =>
	err instanceof Stripe.errors.StripeError &&
	(err.statusCode === 403 ||
		err.statusCode === 404 ||
		err.code === 'resource_missing' ||
		err.code === 'account_invalid' ||
		err.type === 'StripePermissionError');

const stripeUnavailable = (what: string, err: unknown): never => {
	console.error(`Stripe failed while ${what}:`, err);
	error(502, 'Stripe could not be reached just now. Please try again.');
};

const readStoredAccountId = async (artistId: string) => {
	const { data, error: queryError } = await supabase
		.from(TABLES.artists)
		.select('name, stripe_account_id')
		.eq('id', artistId)
		.single();
	if (queryError || !data) error(404, 'Artist not found');
	return {
		name: data.name as string,
		// Exactly what's in the column. A blank string (left by a hand edit) is not NULL, and the
		// guarded save below has to match it as it is.
		storedValue: (data.stripe_account_id as string | null) ?? null,
		accountId: (data.stripe_account_id as string | null) || null
	};
};

// Soli's connected accounts are Stripe "Accounts v2" accounts with the recipient configuration:
// they receive transfers from Soli's balance and pay out to the artist's bank, with the Express
// dashboard. Stripe requires the platform to carry the losses and collect the fees for that setup.
type ConnectedAccount = Awaited<ReturnType<typeof stripe.v2.core.accounts.retrieve>>;

// null if the stored account can't be used by Soli, so the caller can start afresh
const retrieveOurAccount = async (accountId: string) => {
	try {
		return await stripe.v2.core.accounts.retrieve(accountId, {
			include: ['configuration.recipient', 'requirements']
		});
	} catch (err) {
		if (isNotOurAccount(err)) return null;
		return stripeUnavailable('retrieving a connected account', err);
	}
};

const capabilitiesOf = (account: ConnectedAccount) =>
	account.configuration?.recipient?.capabilities?.stripe_balance;

const statusOf = (account: ConnectedAccount): StripeConnectStatus => {
	// Soli only needs to be able to transfer money in; Stripe pays it on to the artist's bank
	const transfers = capabilitiesOf(account)?.stripe_transfers?.status;
	if (transfers === 'active') return { state: 'ready' };

	const waitingOnArtist = account.requirements?.entries?.some(
		(entry) => entry.awaiting_action_from === 'user'
	);
	if (waitingOnArtist) return { state: 'incomplete' };
	if (transfers === 'pending') return { state: 'pending' };
	return { state: 'incomplete' };
};

const getStatus = (account: ConnectedAccount) => statusOf(account).state;

export const getStripeConnectStatus = async (artistId: string): Promise<StripeConnectStatus> => {
	const { accountId } = await readStoredAccountId(artistId);
	if (!accountId) return { state: 'not_connected' };
	const account = await retrieveOurAccount(accountId);
	if (!account) return { state: 'not_connected', unusableAccountOnFile: true };
	return statusOf(account);
};

/**
 * A one-time Stripe-hosted page where the artist sets up (or finishes setting up) getting paid.
 * Creates their connected account on the first go, and replaces a stored id that can't be paid.
 * Never replaces one that works.
 */
export const createOnboardingUrl = async (
	artistId: string,
	email?: string,
	country: string = DEFAULT_PAYOUT_COUNTRY
) => {
	const { name, accountId: stored, storedValue } = await readStoredAccountId(artistId);

	let accountId = stored;
	if (accountId && !(await retrieveOurAccount(accountId))) accountId = null;

	if (!accountId) {
		let created: ConnectedAccount;
		try {
			created = await stripe.v2.core.accounts.create(
				{
					contact_email: email,
					display_name: name,
					dashboard: 'express',
					identity: { country: country.toLowerCase() as Lowercase<typeof country> },
					configuration: {
						recipient: {
							capabilities: {
								stripe_balance: { stripe_transfers: { requested: true } }
							}
						}
					},
					defaults: {
						// UK accounts are paid in pounds. For other countries Stripe picks the local
						// currency, which is untested here until payouts abroad are switched on.
						...(country === DEFAULT_PAYOUT_COUNTRY ? { currency: 'gbp' as const } : {}),
						responsibilities: { fees_collector: 'application', losses_collector: 'application' }
					},
					metadata: { soli_artist_id: artistId }
				},
				// Two quick clicks make one account, not two
				{ idempotencyKey: `soli-express-${artistId}-${country}-${stored ?? 'none'}` }
			);
		} catch (err) {
			return stripeUnavailable('creating a connected account', err);
		}

		// Only store it if nobody else has changed the stored id since we read it
		const update = supabase
			.from(TABLES.artists)
			.update({ stripe_account_id: created.id })
			.eq('id', artistId);
		const { data: updated, error: updateError } = await (
			storedValue === null
				? update.is('stripe_account_id', null)
				: update.eq('stripe_account_id', storedValue)
		).select('id');
		if (updateError) {
			console.error('Could not store the new Stripe account id', updateError);
			error(500, 'Could not save your Stripe account. Please try again.');
		}
		if (updated?.length) {
			accountId = created.id;
		} else {
			// Another request got there first; use theirs. The spare Stripe account stays unused.
			accountId = (await readStoredAccountId(artistId)).accountId;
			if (!accountId) error(409, 'Please try again');
		}
	}

	try {
		const link = await stripe.v2.core.accountLinks.create({
			account: accountId,
			use_case: {
				type: 'account_onboarding',
				account_onboarding: {
					configurations: ['recipient'],
					refresh_url: dashboardUrl(artistId, 'refresh'),
					return_url: dashboardUrl(artistId, 'return')
				}
			}
		});
		return link.url;
	} catch (err) {
		return stripeUnavailable('creating an onboarding link', err);
	}
};

// A one-time link into the artist's own Stripe Express dashboard (balance, payouts, bank details)
export const createDashboardUrl = async (artistId: string) => {
	const { accountId } = await readStoredAccountId(artistId);
	const account = accountId ? await retrieveOurAccount(accountId) : null;
	if (!accountId || !account || getStatus(account) === 'incomplete') {
		error(409, 'Finish setting up payouts before opening your Stripe dashboard.');
	}
	try {
		return (await stripe.accounts.createLoginLink(accountId)).url;
	} catch (err) {
		return stripeUnavailable('creating a dashboard link', err);
	}
};
