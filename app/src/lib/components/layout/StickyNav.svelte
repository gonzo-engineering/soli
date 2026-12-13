<script lang="ts">
	import { ButtonWrapper, Icon } from '@soli/shared/components';
	import type { ArtistHydrated, IconKey, Listener, TrackHydrated } from '@soli/shared/types';

	import { userState } from '$lib/global/state.svelte';
	import { getHydratedRelease } from '$lib/remote-functions/releases.remote';
	import AudioPlayer from '../audio-player/AudioPlayer.svelte';
	import PlaybackError from '../audio-player/PlaybackError.svelte';
	import { page } from '$app/state';

	let {
		searchIsOpen = $bindable(),
		userId,
		userProfileData,
		userLikedTracks,
		userLinkedArtists
	}: {
		searchIsOpen: boolean;
		userId: string;
		userProfileData: Listener;
		userLikedTracks: TrackHydrated[];
		userLinkedArtists: ArtistHydrated[];
	} = $props();

	let currentReleaseHydrated = $derived(
		userState.activeSongRelease?.id
			? await getHydratedRelease(userState.activeSongRelease?.id)
			: null
	);

	const isActive = (path: string) => {
		if (path === '/') {
			return page.url.pathname === '/';
		}
		return page.url.pathname.startsWith(path);
	};

	const navLinks: { sectionRoot: string; icon: IconKey; label: string }[] = [
		{ sectionRoot: '/me/collection', icon: 'vinyl', label: 'Collection' },
		{ sectionRoot: '/me/mixtapes', icon: 'cassette', label: 'Mixtapes' }
	];
</script>

<nav>
	<PlaybackError />
	{#if userState.activeSong && userState.activeSongRelease && userProfileData.tokens_balance && userState.activeSongUrl && userId && userProfileData.pay_per_stream && currentReleaseHydrated}
		<AudioPlayer
			{userId}
			userBalance={userProfileData.tokens_balance}
			userPayPerStream={userProfileData.pay_per_stream}
			track={userState.activeSong}
			release={currentReleaseHydrated}
			songUrl={userState.activeSongUrl}
			likedTracks={userLikedTracks}
			linkedArtists={userLinkedArtists}
		/>
	{/if}
	<div class="sticky-nav-buttons">
		<div class="button" class:active={isActive('/')}>
			<a href="/" aria-label="Home">
				<Icon
					key="soliLogo"
					size={32}
					color={isActive('/') ? 'var(--color-background)' : 'var(--color-text)'}
				/>
			</a>
		</div>
		<div class="button" class:active={searchIsOpen}>
			<ButtonWrapper onClickFunction={() => (searchIsOpen = !searchIsOpen)} label="Search">
				<Icon
					key="search"
					size={32}
					color={searchIsOpen ? 'var(--color-background)' : 'var(--color-text)'}
					strokeMode
				/>
			</ButtonWrapper>
		</div>
		{#each navLinks as { sectionRoot: href, icon, label }}
			<div class="button" class:active={isActive(href)}>
				<a {href} aria-label={label}>
					<Icon
						key={icon}
						size={32}
						color={isActive(href) ? 'var(--color-background)' : 'var(--color-text)'}
					/>
				</a>
			</div>
		{/each}
	</div>
</nav>

<style>
	nav {
		flex-shrink: 0;
		background-color: var(--color-background-secondary);
		box-shadow: var(--box-shadow);
		padding-bottom: env(safe-area-inset-bottom);
	}
	.sticky-nav-buttons {
		display: flex;
		justify-content: space-around;
		align-items: center;
		padding: 1rem;
	}
	a {
		display: flex;
		flex-direction: column;
		align-items: center;
	}
	.button {
		padding: 0.25rem;
		border-radius: 4px;
	}
	.button.active {
		background-color: var(--color-text);
	}
</style>
