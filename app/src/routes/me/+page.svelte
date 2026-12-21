<script lang="ts">
	import { prettifyBalance, prettifyPennies } from '$lib/utils/index';
	import ContentBlock from '$lib/components/ContentBlock.svelte';
	import { tokensCheckout, updateUserSettings } from '$lib/remote-functions/user.remote';
	import { signOut } from '$lib/remote-functions/login.remote';
	import {
		PAY_PER_STREAM_MAX,
		PAY_PER_STREAM_MIN,
		PLATFORM_FEE_PERCENTAGE,
		TOP_UP_MAX_TOKENS,
		TOP_UP_MIN_TOKENS
	} from '@soli/shared/config';

	let { data } = $props();

	let { profileData } = $state(data);

	let firstName: string = profileData?.first_name ?? '';

	let tokensTopUpAmount = $state(50);

	const makeTopUpMessage = (numberOfTokens: number) => {
		const tokensFee = numberOfTokens;
		const soliCut = Math.round(tokensFee * PLATFORM_FEE_PERCENTAGE);
		return `Cost: ${prettifyPennies(
			tokensFee + soliCut
		)} (${prettifyPennies(tokensFee)} for the tokens and ${prettifyPennies(soliCut)} for Soli.)`;
	};
</script>

<svelte:head>
	<title>Me · Soli</title>
	<meta name="description" content="Your settings and account details." />
</svelte:head>

<ContentBlock>
	<h2>Me</h2>
	<div class="form-widget">
		<h3>Details and settings</h3>
		<form {...updateUserSettings.enhance(({ submit }) => void submit())}>
			<label>
				First name
				<input {...updateUserSettings.fields.firstName.as('text')} value={firstName} />
			</label>
			<label>
				Pay per stream (tokens)

				<input
					{...updateUserSettings.fields.payPerStream.as('number')}
					value={profileData?.pay_per_stream ?? 3}
					min={PAY_PER_STREAM_MIN}
					max={PAY_PER_STREAM_MAX}
				/>
			</label>
			<button type="submit" class="default-button">Update settings</button>
			{#if updateUserSettings.result?.success}
				<div style="color: lightgreen;">Settings updated successfully!</div>
			{/if}
		</form>
	</div>

	<hr />

	<div>
		<h3>My library</h3>
		<ul>
			<li>
				<a href="/me/collection">Collection</a>
			</li>
			<li>
				<a href="/me/mixtapes">Mixtapes</a>
			</li>
			<li>
				<a href="/me/liked-tracks">Liked tracks</a>
			</li>
		</ul>
	</div>

	{#if data.profileData}
		<hr />

		<div>
			<h3>Balance</h3>
			{#key data.profileData.tokens_balance}
				<div class="balance-amount">
					{prettifyBalance(data.profileData.tokens_balance)} tokens
				</div>
			{/key}
			<p>
				At your chosen rate of <span class="bold"
					>{data.profileData.pay_per_stream} tokens per stream</span
				>
				you can stream
				<span class="bold"
					>{Math.floor(data.profileData.tokens_balance / data.profileData.pay_per_stream)}</span
				> more songs before needing to top up again.
			</p>
			<h4>Top up</h4>
			<form>
				<label>
					Add
					<input
						type="number"
						name="amount"
						min={TOP_UP_MIN_TOKENS}
						max={TOP_UP_MAX_TOKENS}
						step="1"
						placeholder="Top up amount"
						bind:value={tokensTopUpAmount}
					/> tokens
				</label>
				<p>{makeTopUpMessage(tokensTopUpAmount)}</p>
				<button class="default-button"
					onclick={() =>
						tokensCheckout({
							topUpAmount: Math.round(tokensTopUpAmount * 1.1)
						}).then(({ url }) => {
							window.location.href = url;
						})}>Top up</button
				>
			</form>
		</div>
	{/if}

	<hr />

	<button class="default-button"
		onclick={() => {
			signOut().then(() => {
				location.reload();
			});
		}}>Sign Out</button
	>
</ContentBlock>

<style>
	form {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		margin-bottom: 1rem;
	}
	input,
	button {
		border-radius: 0.5rem;
		padding: 0.2rem 0.5rem;
	}
	.balance-amount {
		font-size: 1.4rem;
		font-weight: 600;
		margin: 0.5rem 0;
	}
	.bold {
		font-weight: 600;
	}
	button:hover {
		opacity: 0.8;
		cursor: pointer;
	}
	hr {
		margin: 2rem 0;
	}
</style>
