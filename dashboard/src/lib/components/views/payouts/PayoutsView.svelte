<script lang="ts">
	import type { Artist } from '@soli/shared/types';
	import { ButtonWrapper } from '@soli/shared/components';
	import Card from '../../layout/Card.svelte';
	import { MIN_PAYOUT_PENCE } from '@soli/shared/config';
	import { dashboardState } from '$lib/state.svelte';
	import {
		getStripeStatus,
		openStripeDashboard,
		startStripeOnboarding
	} from '$lib/remote-functions/stripe.remote';

	let { activeArtist }: { activeArtist: Artist } = $props();

	const status = $derived(getStripeStatus(activeArtist.id));
	const stage = $derived(status.current?.state);

	let busy = $state(false);
	let failure = $state('');

	// Both actions hand back a one-time Stripe address, so the page is left for it
	const goToStripe = async (getUrl: (artistId: string) => Promise<string>) => {
		if (busy) return;
		busy = true;
		failure = '';
		try {
			window.location.href = await getUrl(activeArtist.id);
		} catch {
			failure = 'Something went wrong talking to Stripe. Please try again in a moment.';
			busy = false;
		}
	};

	const checkAgain = () => status.refresh();
	const minimumPayout = `£${(MIN_PAYOUT_PENCE / 100).toFixed(0)}`;
</script>

<div class="payouts">
	<h2>Payouts</h2>
	<p>
		Soli pays artists through Stripe every week, once their unpaid earnings reach {minimumPayout}.
		Anything less carries over to the next week. You set up your payout details once, on Stripe's
		own page. Soli never sees your bank or identity details.
	</p>

	{#if dashboardState.stripeNotice === 'refresh'}
		<div>That setup link has expired. Carry on below to get a fresh one.</div>
	{/if}

	{#if status.error}
		<div>We couldn't check your Stripe account just now.</div>
		<ButtonWrapper label="Try again" onClickFunction={checkAgain}>
			<Card>Try again</Card>
		</ButtonWrapper>
	{:else if !stage}
		<p>Checking your Stripe account…</p>
	{:else if stage === 'ready'}
		<div>You're set up. Earnings of {minimumPayout} or more are paid out every week.</div>
		<ButtonWrapper
			label="Open your Stripe dashboard"
			onClickFunction={() => goToStripe(openStripeDashboard)}
		>
			<Card>{busy ? 'Opening…' : 'Open your Stripe dashboard'}</Card>
		</ButtonWrapper>
	{:else if stage === 'pending'}
		<div>
			Stripe is checking your details. This usually doesn't take long, and you'll be paid once it's
			done.
		</div>
		<ButtonWrapper label="Check again" onClickFunction={checkAgain}>
			<Card>Check again</Card>
		</ButtonWrapper>
	{:else}
		{#if stage === 'incomplete'}
			<div>Your setup isn't finished yet. Stripe still needs a few details from you.</div>
		{:else if status.current?.unusableAccountOnFile}
			<div>
				The Stripe account saved for you isn't connected to Soli, so we can't pay into it. Setting
				up again below creates one that is.
			</div>
		{:else}
			<div>Set up your payouts to start getting paid for your streams.</div>
		{/if}
		<ButtonWrapper
			label={stage === 'incomplete' ? 'Continue setup' : 'Set up payouts'}
			onClickFunction={() => goToStripe(startStripeOnboarding)}
		>
			<Card>
				{busy ? 'Opening Stripe…' : stage === 'incomplete' ? 'Continue setup' : 'Set up payouts'}
			</Card>
		</ButtonWrapper>
	{/if}

	{#if failure}
		<p class="failure" role="alert">{failure}</p>
	{/if}
</div>

<style>
	.payouts {
		width: 100%;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 1rem;
	}
	.failure {
		color: var(--color-error, #ff6b6b);
	}
</style>
