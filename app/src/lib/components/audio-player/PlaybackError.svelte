<script lang="ts">
	import { fade } from 'svelte/transition';
	import { userState } from '$lib/global/state.svelte';

	const SHOWN_FOR_MS = 8000;

	// Dismisses itself after a while, restarting the clock whenever there is a new message
	$effect(() => {
		if (!userState.playbackError) return;
		const timer = setTimeout(() => (userState.playbackError = null), SHOWN_FOR_MS);
		return () => clearTimeout(timer);
	});
</script>

{#if userState.playbackError}
	<div class="playback-error" transition:fade>
		<p role="alert">{userState.playbackError}</p>
		<button onclick={() => (userState.playbackError = null)}>Dismiss</button>
	</div>
{/if}

<style>
	.playback-error {
		position: fixed;
		top: 50%;
		left: 50%;
		transform: translate(-50%, -50%);
		max-width: min(90vw, 24rem);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.5rem;
		background-color: #a94c4c;
		color: var(--color-text);
		padding: 0.75rem 1rem;
		border-radius: 12px;
		box-shadow: var(--box-shadow);
		text-align: center;
		z-index: 2000;
	}
	p {
		margin: 0;
		font-weight: bold;
	}
	button {
		background: none;
		border: 1px solid currentColor;
		border-radius: 8px;
		color: inherit;
		font: inherit;
		padding: 0.15rem 0.6rem;
		cursor: pointer;
	}
</style>
