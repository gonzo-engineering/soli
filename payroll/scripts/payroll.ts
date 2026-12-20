import { MIN_PAYOUT_PENCE, STRIPE_API_VERSION, TOPUP_FEE_HOLD_DAYS } from '@soli/shared/config';
import { createClient } from '@supabase/supabase-js';
import Stripe from 'stripe';
import 'dotenv/config';

const SUPABASE_URL = process.env.PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const STRIPE_KEY = process.env.STRIPE_SECRET_KEY;

const TABLES = {
	artists: 'artists',
	earningsLedger: 'earnings_ledger',
	payouts: 'payouts',
	tokenTopups: 'token_topups'
};

if (!SUPABASE_URL || !SUPABASE_KEY || !STRIPE_KEY) {
	console.error('Missing environment variables');
	process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });

const stripe = new Stripe(STRIPE_KEY, {
	apiVersion: STRIPE_API_VERSION
});

// Always pay midnight UTC → midnight UTC
const periodEnd = new Date();
periodEnd.setUTCHours(0, 0, 0, 0);

const periodStart = new Date(periodEnd);
periodStart.setUTCDate(periodEnd.getUTCDate() - 7);

console.log(`Running payroll for period ${periodStart.toISOString()} → ${periodEnd.toISOString()}`);

// 1. Create payout record (acts as a lock)
const { data: payout, error: payoutError } = await supabase
	.from(TABLES.payouts)
	.insert({
		period_start: periodStart.toISOString(),
		period_end: periodEnd.toISOString(),
		status: 'pending'
	})
	.select()
	.single();

if (payoutError) {
	console.error('Failed to create payout record (already run?)', payoutError);
	process.exit(1);
}

// Soli's share of the top-ups. A listener pays more than the tokens they get, and that gap is
// Soli's. It already sits in the Stripe balance, so nothing is sent anywhere: this marks the fee on
// each top-up as accounted for in this payout, so every fee is counted exactly once and the weekly
// total can be read back (sum of fee_pence grouped by fee_payout_id). Fees are held for a few days
// first, in case a top-up is refunded. Returns true if it couldn't be done.
const accountForTopUpFees = async () => {
	const feeCutoff = new Date(periodEnd);
	feeCutoff.setUTCDate(feeCutoff.getUTCDate() - TOPUP_FEE_HOLD_DAYS);

	const { data: accountedTopups, error: feeError } = await supabase
		.from(TABLES.tokenTopups)
		.update({ fee_payout_id: payout.id })
		.is('fee_payout_id', null)
		.not('fee_pence', 'is', null)
		.lt('created_at', feeCutoff.toISOString())
		.select('fee_pence');

	if (feeError) {
		console.error('Could not account for the top-up fees', feeError);
		return true;
	}
	const feeTotal = (accountedTopups ?? []).reduce((sum, row) => sum + (row.fee_pence as number), 0);
	console.log(
		`Soli's share of ${accountedTopups?.length ?? 0} top-up(s) from before ${feeCutoff.toISOString().slice(0, 10)}: £${(feeTotal / 100).toFixed(2)}`
	);
	return false;
};

// 2. Fetch unpaid earnings for the period (and before for carry-overs)
const { data: ledgerRows, error: ledgerError } = await supabase
	.from(TABLES.earningsLedger)
	.select('id, artist_id, tokens_earned')
	.is('payout_id', null)
	.lt('earned_at', periodEnd.toISOString());

if (ledgerError) {
	console.error('Error fetching earnings ledger', ledgerError);
	process.exit(1);
}

if (!ledgerRows || ledgerRows.length === 0) {
	console.log('No earnings to pay out for this period');
	const feeFailed = await accountForTopUpFees();
	await supabase.from(TABLES.payouts).update({ status: 'paid' }).eq('id', payout.id);
	process.exit(feeFailed ? 1 : 0);
}

// 3. Aggregate earnings by artist
const earningsByArtist = ledgerRows.reduce<Record<string, { total: number; ledgerIds: string[] }>>(
	(acc, row) => {
		if (!acc[row.artist_id]) {
			acc[row.artist_id] = { total: 0, ledgerIds: [] };
		}
		acc[row.artist_id].total += row.tokens_earned;
		acc[row.artist_id].ledgerIds.push(row.id);
		return acc;
	},
	{}
);

// 4. Fetch artist payout details
const artistIds = Object.keys(earningsByArtist);

const { data: artists, error: artistError } = await supabase
	.from(TABLES.artists)
	.select('id, name, stripe_account_id')
	.in('id', artistIds);

if (artistError || !artists) {
	console.error('Error fetching artists', artistError);
	process.exit(1);
}

// 5. Payout rules
// An artist's ledger rows are claimed for this payout *before* their money moves, and handed back
// only if Stripe turns the transfer down. So a run that dies part-way can leave someone unpaid
// (and logged below), but never paid twice.
let failures = 0;

const claimLedgerRows = (ids: string[]) =>
	supabase
		.from(TABLES.earningsLedger)
		.update({ payout_id: payout.id })
		.in('id', ids)
		.is('payout_id', null)
		.select('id');

const releaseLedgerRows = async (artistName: string, ids: string[]) => {
	const { error } = await supabase
		.from(TABLES.earningsLedger)
		.update({ payout_id: null })
		.in('id', ids)
		.eq('payout_id', payout.id);
	if (error) {
		console.error(
			`NEEDS ATTENTION: ${artistName} was not paid, but ${ids.length} of their ledger rows are still marked as part of payout ${payout.id}`,
			error
		);
	}
};

// Stripe refused the request outright, so no money moved. A timeout or a 5xx could have gone
// either way, so those are never treated as "not paid".
const stripeRefused = (err: unknown) =>
	err instanceof Stripe.errors.StripeError &&
	typeof err.statusCode === 'number' &&
	err.statusCode >= 400 &&
	err.statusCode < 500 &&
	err.statusCode !== 409;

for (const artist of artists) {
	const earnings = earningsByArtist[artist.id];
	if (!earnings) continue;

	if (earnings.total < MIN_PAYOUT_PENCE) {
		console.log(
			`Holding ${artist.name}: £${(earnings.total / 100).toFixed(2)} is under the £${(MIN_PAYOUT_PENCE / 100).toFixed(2)} minimum, so it carries over to the next run`
		);
		continue;
	}

	if (!artist.stripe_account_id) {
		console.warn(`Skipping ${artist.name}: no Stripe account`);
		continue;
	}

	const claim = await claimLedgerRows(earnings.ledgerIds);
	const claimedIds = (claim.data ?? []).map((row) => row.id as string);
	if (claim.error || claimedIds.length !== earnings.ledgerIds.length) {
		failures++;
		console.error(
			`Could not claim ${artist.name}'s earnings`,
			claim.error ?? 'some rows were already part of another payout'
		);
		if (claimedIds.length > 0) await releaseLedgerRows(artist.name, claimedIds);
		continue;
	}

	try {
		// 6. Send Stripe transfer. The key makes a retry of this same payout a no-op at Stripe.
		await stripe.transfers.create(
			{
				amount: earnings.total,
				currency: 'gbp',
				destination: artist.stripe_account_id,
				description: `Weekly payout ${periodStart.toLocaleDateString()}–${periodEnd.toLocaleDateString()}`,
				metadata: { payout_id: payout.id, artist_id: artist.id }
			},
			{ idempotencyKey: `soli-payout-${payout.id}-${artist.id}` }
		);
		console.log(`Paid £${(earnings.total / 100).toFixed(2)} to ${artist.name}`);
	} catch (err) {
		failures++;
		console.error(`Failed paying ${artist.name}`, err);
		if (stripeRefused(err)) {
			// 7. Nothing was sent: their earnings go back to wait for the next run
			await releaseLedgerRows(artist.name, earnings.ledgerIds);
		} else {
			console.error(
				`NEEDS ATTENTION: unclear whether ${artist.name} was paid. Their earnings stay claimed by payout ${payout.id}. Look for a Stripe transfer with metadata payout_id=${payout.id}, artist_id=${artist.id}.`
			);
		}
	}
}

// 8. Soli's share of the top-ups (see accountForTopUpFees)
const feeStepFailed = await accountForTopUpFees();

// 9. Finalise payout record. Only a run where everyone was paid counts as paid.
if (failures > 0) {
	console.error(`${failures} artist(s) were not paid. Payout ${payout.id} stays 'pending'.`);
	process.exit(1);
}

const { error: finaliseError } = await supabase
	.from(TABLES.payouts)
	.update({ status: 'paid' })
	.eq('id', payout.id);
if (finaliseError) {
	console.error('Everyone was paid but the payout record could not be finalised', finaliseError);
	process.exit(1);
}

if (feeStepFailed) process.exit(1);

console.log('Payroll complete');
