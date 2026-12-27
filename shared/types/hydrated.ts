import type { Artist, Collection, Label, Mixtape, Release, Track, TrackArtist } from './core';

export interface ReleaseHydrated extends Release {
	artist: Artist;
	tracks: Track[];
}

export interface TrackHydrated extends Track {
	release: Release;
	artist: Artist;
}

// Someone credited on a track, with their name. For the track's own artist, who sees every credit.
export interface TrackCredit extends Omit<TrackArtist, 'track_id'> {
	artist: Pick<Artist, 'id' | 'name'>;
}

// A track an artist has been credited on, with the track's own artist. For the credited artist,
// who sees their credits and answers them.
export interface ArtistCredit extends Omit<TrackArtist, 'artist_id'> {
	track: { id: string; title: string; artist: Pick<Artist, 'id' | 'name'> };
}

export interface ArtistHydrated extends Artist {
	releases: Release[];
	label?: Label;
}

export interface CollectionHydrated extends Collection {
	releases: ReleaseHydrated[];
}

export interface MixtapeHydrated extends Mixtape {
	tracks: TrackHydrated[];
}

export interface LabelHydrated extends Label {
	artists: Artist[];
}
