import { userState } from '$lib/global/state.svelte';
import { playbackErrorMessage, type PlaybackFailure } from './playback-errors';
import { getTrackUrl, startPlay } from '$lib/remote-functions/listening.remote';
import type { MixtapeHydrated, Release, Track } from '@soli/shared/types';

// Stops the current track and tells the listener why. Clearing the song also drops its play
// session, so pressing play on the same track starts a fresh one instead of toggling pause.
export const stopPlayback = (failure: PlaybackFailure | string) => {
	userState.playbackError = typeof failure === 'string' ? failure : playbackErrorMessage(failure);
	userState.activeSong = null;
	userState.activeSongRelease = null;
	userState.activeSongUrl = null;
	userState.activeStreamSessionId = null;
	userState.activeSongEncrypted = false;
	userState.activeSongIsPaused = false;
	userState.autoPlay = false;
};

export const setActiveSong = async (
	song: Track,
	release: Release,
	userBalance: number,
	userPayPerStream: number,
	mixtape?: MixtapeHydrated
) => {
	userState.playbackError = null;
	if (userBalance < userPayPerStream) {
		userState.playbackError = 'You don’t have enough tokens to play this track.';
		return;
	}

	try {
		// Encrypted tracks open a server-side play session; tracks without an encrypted copy
		// yet fall back to the old signed-URL path, so both can coexist during the migration.
		const play = await startPlay(song.id);
		if (play.status === 'insufficient') {
			userState.playbackError = 'You don’t have enough tokens to play this track.';
			return;
		}
		const encrypted = play.status === 'ok';
		const songUrl = encrypted ? play.playlistUrl : await getTrackUrl(song.id);

		userState.activeSong = song;
		userState.activeSongRelease = release;
		userState.activeSongEncrypted = encrypted;
		userState.activeStreamSessionId = encrypted ? play.sessionId : crypto.randomUUID();
		userState.activeSongUrl = songUrl;
		userState.activeMixtape = mixtape || null;
	} catch (err) {
		console.error('Could not start playback:', err);
		userState.playbackError = 'Couldn’t start this track. Please try again.';
	}
};
