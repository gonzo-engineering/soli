<script lang="ts">
	import type { Release, Track, Listener } from '@soli/shared/types';
	import { ButtonWrapper, Icon } from '@soli/shared/components';

	import { setActiveSong } from '$lib/utils/audio-playback';
	import { userState } from '$lib/global/state.svelte';

	let {
		track,
		release,
		userProfile,
		releaseIsNotOutYet = false
	}: {
		track: Track;
		release: Release;
		userProfile: Listener | null;
		releaseIsNotOutYet?: boolean;
	} = $props();
</script>

<span class="track-play">
	{#if userProfile && !releaseIsNotOutYet}
		<ButtonWrapper
			label={track.id === userState.activeSong?.id && !userState.activeSongIsPaused
				? 'Pause'
				: 'Play'}
			onClickFunction={() => {
				if (track.id == userState.activeSong?.id) {
					userState.activeSongIsPaused = !userState.activeSongIsPaused;
				} else {
					setActiveSong(track, release, userProfile.tokens_balance, userProfile.pay_per_stream);
					userState.autoPlay = false;
				}
			}}
		>
			{#if track.id === userState.activeSong?.id && !userState.activeSongIsPaused}
				<Icon key="pause" size={26} circled />
			{:else}
				<Icon key="play" size={26} circled />
			{/if}
		</ButtonWrapper>
	{:else}
		<button
			class="play-button"
			onclick={() =>
				alert(
					!userProfile
						? 'You must be logged in to listen to music.'
						: 'This release is not out yet. Be patient!'
				)}
		>
			<Icon key="play" size={26} circled />
		</button>
	{/if}
</span>

<style>
	.track-play {
		display: flex;
	}
	/* The icon's size is an attribute, so wider screens override it here */
	@media (min-width: 900px) {
		.track-play :global(svg) {
			width: 34px;
			height: 34px;
		}
	}
	button {
		background: none;
		border: none;
		color: gray;
		cursor: pointer;
		padding: 0;
		display: flex;
		align-items: center;
		justify-content: center;
	}
</style>
