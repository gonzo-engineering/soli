<script lang="ts">
	import { trackIdFromKeyUri } from '@soli/shared/audio';
	import { STREAM_THRESHOLD_SECONDS } from '@soli/shared/config';
	import type { ArtistHydrated, ReleaseHydrated, Track } from '@soli/shared/types';
	import { ButtonWrapper, Icon } from '@soli/shared/components';
	import { IMAGE_WIDTHS, isUuid } from '@soli/shared/utils';

	import { invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import { API_BASE } from '$lib/global/config';
	import { userState } from '$lib/global/state.svelte.js';
	import { commitPlay } from '$lib/remote-functions/listening.remote';
	import { makeImageLink } from '$lib/utils';
	import { setActiveSong, stopPlayback } from '$lib/utils/audio-playback';
	import Logo from '../layout/Logo.svelte';
	import TrackLikeButton from '../releases/TrackLikeButton.svelte';
	import { fade, slide } from 'svelte/transition';
	import PlayerControls from './PlayerControls.svelte';
	import SpinningRecord from './SpinningRecord.svelte';

	let {
		userBalance,
		userPayPerStream,
		track,
		release,
		songUrl,
		linkedArtists
	}: {
		userBalance: number;
		userPayPerStream: number;
		track: Track;
		release: ReleaseHydrated;
		songUrl: string;
		linkedArtists: ArtistHydrated[];
	} = $props();

	let fullPage = $state(false);
	let audioElement: HTMLAudioElement | null = $state(null);
	let charged = $state(false);
	let paymentPopupVisible = $state(false);
	let listenedSeconds = $state(0);
	let lastTime = $state(0);
	let currentTime = $state(0);
	let duration = $state(0);

	let artistIsLinkedToUser = $derived(
		linkedArtists.some((linkedArtist) => linkedArtist.id === release.artist_id)
	);

	const onTimeUpdate = async () => {
		if (!audioElement || charged) return;

		const delta = audioElement.currentTime - lastTime;

		if (delta > 0 && delta < 1.5) {
			listenedSeconds += delta;
		}

		lastTime = audioElement.currentTime;

		if (listenedSeconds >= STREAM_THRESHOLD_SECONDS) {
			charged = true;
			const chargeResult = await chargeForStreamAndLog();
			// Reload the profile so the next track in a release or mixtape is checked against the
			// balance as it is now, not as it was when the page loaded
			void invalidate('app:profile');
			if (chargeResult.success && !artistIsLinkedToUser) {
				showPaymentPopup();
			} else if (!chargeResult.success) {
				console.error('Error charging for stream');
			}
		}
	};

	// The tracks played in order: a mixtape's, or else the release's
	const siblingTracks = $derived(userState.activeMixtape?.tracks ?? release.tracks);
	const currentIndex = $derived(siblingTracks.findIndex((sibling) => sibling.id === track.id));
	const hasPrevious = $derived(currentIndex > 0);
	const hasNext = $derived(currentIndex !== -1 && currentIndex < siblingTracks.length - 1);

	// Starts the track before or after this one. False if there isn't one.
	const playNeighbour = (offset: 1 | -1) => {
		if (currentIndex === -1) return false;
		const song = siblingTracks[currentIndex + offset];
		if (!song) return false;
		const mixtape = userState.activeMixtape;
		const songRelease = mixtape ? mixtape.tracks[currentIndex + offset].release : release;
		setActiveSong(song, songRelease, userBalance, userPayPerStream, mixtape ?? undefined);
		return true;
	};

	const onEnded = () => {
		if (!userState.autoPlay) return;
		if (!playNeighbour(1)) userState.autoPlay = false;
	};

	const seekTo = (seconds: number) => {
		if (audioElement) audioElement.currentTime = seconds;
		currentTime = seconds;
	};

	const onNext = () => playNeighbour(1);
	// Like most players: a few seconds in, "previous" goes back to the start of this track
	const RESTART_AFTER_SECONDS = 3;
	const onPrevious = () => {
		if (currentTime > RESTART_AFTER_SECONDS || !hasPrevious) {
			seekTo(0);
		} else {
			playNeighbour(-1);
		}
	};

	// Where on the track the listener gets charged, if they carry on listening: what is left of the
	// 30 seconds, on from where they are. Skipping ahead moves it along, as skipped time doesn't
	// count. Nowhere once charged, on the artist's own tracks, or if the track is too short.
	const chargeMarkerSeconds = $derived.by(() => {
		if (charged || artistIsLinkedToUser || !Number.isFinite(duration) || duration <= 0) return null;
		const at = currentTime + (STREAM_THRESHOLD_SECONDS - listenedSeconds);
		return at < duration ? at : null;
	});
	const chargeMarkerPercent = $derived(
		chargeMarkerSeconds === null ? null : (chargeMarkerSeconds / duration) * 100
	);

	const progressPercent = $derived(
		Number.isFinite(duration) && duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0
	);

	// Tapping the title area of the minimised player opens the full one. Links and buttons inside
	// it (the artist, the heart) keep doing their own thing. The chevron is the keyboard route.
	const expandFromTitle = (event: MouseEvent) => {
		if (fullPage) return;
		if ((event.target as HTMLElement).closest('a, button, form, [role="button"]')) return;
		fullPage = true;
	};

	const syncTime = () => {
		if (!audioElement) return;
		currentTime = audioElement.currentTime;
		duration = audioElement.duration;
	};

	const showPaymentPopup = () => {
		paymentPopupVisible = true;
		setTimeout(() => {
			paymentPopupVisible = false;
		}, 3000);
	};

	// The server charges the listener against the play session opened when the track started, logs
	// the stream and credits the artist (artists' own tracks are free).
	const chargeForStreamAndLog = async () => {
		if (!userState.activeStreamSessionId) return { success: false };
		const result = await commitPlay(userState.activeStreamSessionId);
		return { success: result.success };
	};

	// Lets the lock screen and headphone buttons skip tracks too
	$effect(() => {
		if (!('mediaSession' in navigator)) return;
		const setHandler = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
			try {
				navigator.mediaSession.setActionHandler(action, handler);
			} catch {
				// A browser that doesn't know this action
			}
		};
		setHandler('previoustrack', hasPrevious ? onPrevious : null);
		setHandler('nexttrack', hasNext ? onNext : null);
		return () => {
			setHandler('previoustrack', null);
			setHandler('nexttrack', null);
		};
	});

	$effect(() => {
		if ('mediaSession' in navigator) {
			navigator.mediaSession.metadata = new MediaMetadata({
				title: track.title,
				artist: release.artist.name,
				album: release.title,
				artwork: IMAGE_WIDTHS.map((size) => ({
					src: makeImageLink(release.artwork_ipfs_cid, size),
					sizes: `${size}x${size}`,
					type: 'image/png'
				}))
			});
		}
	});

	// Stream the encrypted HLS playlist from IPFS and fetch the key from the API
	$effect(() => {
		if (!audioElement || !songUrl) return;
		const element = audioElement;
		const playSessionId = userState.activeStreamSessionId;
		let hls: { destroy: () => void } | undefined;
		let cancelled = false;

		(async () => {
			const { default: Hls } = await import('hls.js');
			const {
				data: { session }
			} = await page.data.supabase.auth.getSession();
			if (cancelled) return;
			if (!session || !playSessionId) {
				stopPlayback('You’re signed out. Sign in again to listen.');
				return;
			}
			if (!Hls.isSupported()) {
				stopPlayback(
					'This browser can’t play this track yet. Try updating it, or use another browser.'
				);
				return;
			}

			const instance = new Hls({
				// The playlist names its key as soli-key://<trackId>; point that at this app's API.
				// Credentials go ONLY to the Soli API's key endpoint, never to the IPFS gateway.
				xhrSetup: (xhr, url) => {
					const trackId = trackIdFromKeyUri(url);
					if (!isUuid(trackId)) return;
					xhr.open('GET', `${API_BASE}/key/${trackId}`, true);
					xhr.setRequestHeader('Authorization', `Bearer ${session.access_token}`);
					xhr.setRequestHeader('X-Play-Session', playSessionId);
				}
			});
			instance.on(Hls.Events.ERROR, (_event, data) => {
				// Without the key nothing can be decrypted, so a failed key fetch is final even
				// if hls.js would retry it
				const keyFailed =
					data.details === Hls.ErrorDetails.KEY_LOAD_ERROR ||
					data.details === Hls.ErrorDetails.KEY_LOAD_TIMEOUT;
				if (cancelled || !(data.fatal || keyFailed)) return;
				console.error('Playback error:', data.type, data.details, data.response?.code);
				stopPlayback({ details: data.details, responseCode: data.response?.code });
			});
			instance.loadSource(songUrl);
			instance.attachMedia(element);
			hls = instance;
		})();

		return () => {
			cancelled = true;
			hls?.destroy();
		};
	});

	$effect(() => {
		if (!songUrl || !track?.id || !audioElement) return;

		listenedSeconds = 0;
		lastTime = 0;
		currentTime = 0;
		duration = 0;
		charged = false;

		audioElement.removeEventListener('timeupdate', onTimeUpdate);
		audioElement.addEventListener('timeupdate', onTimeUpdate);

		return () => {
			audioElement?.removeEventListener('timeupdate', onTimeUpdate);
		};
	});
</script>

<div
	class="audio-player"
	class:full-page={fullPage}
	class:mini={!fullPage}
	transition:slide={{ duration: 300, axis: 'y' }}
>
	{#if !fullPage}
		<div class="progress-line" aria-hidden="true">
			<div class="progress-line-fill" style:width="{progressPercent}%"></div>
			{#if chargeMarkerPercent !== null}
				<div class="progress-line-tick" style:left="{chargeMarkerPercent}%"></div>
			{/if}
		</div>
	{/if}
	{#if fullPage}
		<Logo />
		<h3>Now playing...</h3>
		<SpinningRecord
			artworkUrl={makeImageLink(release.artwork_ipfs_cid, 500)}
			isPaused={userState.activeSongIsPaused}
		/>
	{/if}
	<div class="mobile-wrapper" class:reverse-column={fullPage}>
		{#if fullPage}
			<div class="hidden-on-desktop">
				<ButtonWrapper
					label={fullPage ? 'Minimize player' : 'Expand player'}
					onClickFunction={() => {
						fullPage = !fullPage;
					}}
				>
					<Icon key="chevron" size={36} />
				</ButtonWrapper>
			</div>
		{/if}
		<div class="essentials">
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
			<div class="now-playing-info" onclick={expandFromTitle}>
				<div class="track-text">
					“{track.title}” by
					<a href={`/artists/${release.artist_id}`} onclick={() => (fullPage = false)}
						>{release.artist.name}</a
					>
				</div>
				{#if fullPage}
					<TrackLikeButton trackID={track.id} />
				{/if}
			</div>
			<!-- No native controls: PlayerControls draws them, so they look the same everywhere -->
			<audio
				bind:this={audioElement}
				bind:paused={userState.activeSongIsPaused}
				ontimeupdate={() => {
					syncTime();
					onTimeUpdate();
				}}
				ondurationchange={syncTime}
				onloadedmetadata={syncTime}
				onended={onEnded}
				autoplay
			></audio>
			<PlayerControls
				paused={userState.activeSongIsPaused}
				{currentTime}
				{duration}
				canGoPrevious={hasPrevious || currentTime > RESTART_AFTER_SECONDS}
				canGoNext={hasNext}
				onTogglePlay={() => (userState.activeSongIsPaused = !userState.activeSongIsPaused)}
				{onPrevious}
				{onNext}
				onSeek={seekTo}
				variant={fullPage ? 'full' : 'compact'}
				{chargeMarkerSeconds}
			/>
			{#if !fullPage}
				<ButtonWrapper label="Expand player" onClickFunction={() => (fullPage = true)}>
					<Icon key="chevron" size={36} rotation={180} />
				</ButtonWrapper>
			{/if}
		</div>
	</div>
</div>

{#if paymentPopupVisible}
	<div class="payment-popup" transition:fade>
		{userPayPerStream} token{userPayPerStream !== 1 ? 's' : ''} sent to {release.artist.name}
	</div>
{/if}

<style>
	.audio-player {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: space-evenly;
		text-align: center;
		bottom: 0;
		left: 0;
		right: 0;
		color: var(--color-text);
		background-color: var(--color-background-secondary);
		padding: 1rem 1rem 0 1rem;
	}
	h3 {
		margin: 0;
	}

	/* The minimised player: one line, with a thin progress line along its top edge */
	.audio-player.mini {
		position: relative;
		padding: 0.75rem 2rem 0;
	}
	.mini .mobile-wrapper {
		gap: 0;
	}
	.mini .essentials {
		flex-direction: row;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		width: 100%;
	}
	.mini .now-playing-info {
		flex: 1 1 0;
		min-width: 0;
		/* justify-content: flex-start; */
		text-align: left;
		cursor: pointer;
	}
	.mini .now-playing-info :global(form) {
		flex-shrink: 0;
	}
	.track-text {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.progress-line {
		position: absolute;
		top: 0;
		left: 0;
		right: 0;
		height: 2px;
		background: color-mix(in srgb, var(--color-text) 20%, transparent);
	}
	.progress-line-tick {
		position: absolute;
		top: 0;
		width: 2px;
		height: 4px;
		transform: translateX(-50%);
		background: var(--color-text);
		opacity: 0.7;
		transition: opacity 0.25s linear;
	}

	.progress-line-fill {
		height: 100%;
		background: var(--color-text);
		transition: width 0.25s linear;
	}
	.full-page {
		top: 0;
		position: fixed;
		height: 100vh;
		z-index: 1000;
	}
	.now-playing-info {
		display: flex;
		flex-direction: row;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
	}
	.mobile-wrapper {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		width: 100%;
	}
	.reverse-column {
		flex-direction: column-reverse;
	}
	.essentials {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
	}
	.payment-popup {
		position: fixed;
		top: 50%;
		left: 50%;
		transform: translate(-50%, -50%);
		background-color: #4c77a9;
		color: var(--color-text);
		padding: 0.5rem 1rem;
		border-radius: 12px;
		box-shadow: var(--box-shadow);
		font-size: 1rem;
		min-width: fit-content;
		text-align: center;
		font-weight: bold;
		white-space: nowrap;
		z-index: 2000;
	}
	@media (min-width: 600px) {
		.audio-player {
			padding: 1rem;
		}
		.essentials {
			display: flex;
			flex-direction: row;
			text-align: center;
			justify-content: space-evenly;
			gap: 2rem;
		}
		.hidden-on-desktop {
			display: none;
		}
	}
</style>
