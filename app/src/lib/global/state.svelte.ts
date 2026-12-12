import type { Session } from '@supabase/supabase-js';
import type {
	ArtistHydrated,
	CollectionHydrated,
	Listener,
	MixtapeHydrated,
	Release,
	ReleaseHydrated,
	Track,
	TrackHydrated
} from '@soli/shared/types';

interface UserState {
	activeSong: Track | null;
	activeSongRelease: Release | null;
	activeSongUrl: string | null;
	activeSongIsPaused: boolean;
	autoPlay: boolean;
	activeMixtape: MixtapeHydrated | null;
	activeStreamSessionId: string | null;
	// True when the track plays from an encrypted HLS playlist (activeSongUrl) and is
	// charged through a server play session. False for legacy signed-URL tracks.
	activeSongEncrypted: boolean;
	// A message for the listener when a track could not be played. Shown by PlaybackError.
	playbackError: string | null;
}

export interface UserData {
	session: Session;
	profileData: Listener;
	collections: CollectionHydrated[];
	likedTracks: TrackHydrated[];
	likedReleases: ReleaseHydrated[];
	mixtapes: MixtapeHydrated[];
	followedArtists: string[];
	linkedArtists: ArtistHydrated[];
}

export const userState: UserState = $state({
	activeSong: null,
	activeSongRelease: null,
	activeSongUrl: null,
	activeSongIsPaused: false,
	autoPlay: false,
	activeMixtape: null,
	activeStreamSessionId: null,
	activeSongEncrypted: false,
	playbackError: null
});
