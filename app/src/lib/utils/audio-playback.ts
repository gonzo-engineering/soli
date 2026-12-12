import { userState } from '$lib/global/state.svelte';
import { getTrackUrl, startPlay } from '$lib/remote-functions/listening.remote';
import type { MixtapeHydrated, Release, Track } from '@soli/shared/types';

export const setActiveSong = async (
	song: Track,
	release: Release,
	userBalance: number,
	userPayPerStream: number,
	mixtape?: MixtapeHydrated
) => {
	if (userBalance < userPayPerStream) {
		throw new Error('Not enough balance');
	}

	// Encrypted tracks open a server-side play session; tracks without an encrypted copy
	// yet fall back to the old signed-URL path, so both can coexist during the migration.
	const play = await startPlay(song.id);
	if (play.status === 'insufficient') {
		throw new Error('Not enough balance');
	}
	const encrypted = play.status === 'ok';
	const songUrl = encrypted ? play.playlistUrl : await getTrackUrl(song.id);

	userState.activeSong = song;
	userState.activeSongRelease = release;
	userState.activeSongEncrypted = encrypted;
	userState.activeStreamSessionId = encrypted ? play.sessionId : crypto.randomUUID();
	userState.activeSongUrl = songUrl;
	userState.activeMixtape = mixtape || null;
};
