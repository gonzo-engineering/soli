import { TABLES } from '@soli/shared/config';
import { supabase } from './supabase';

export const INVALID_ISRC_MESSAGE = 'ISRC is not valid (expected e.g. GB-ABC-24-00123)';

// Postgres error code for a unique violation (here: the ISRC is already on a track)
export const UNIQUE_VIOLATION = '23505';

export type IsrcOwner =
	// The track that has the ISRC belongs to this artist, so it's fine to name it
	| { kind: 'own'; trackId: string; title: string }
	// Someone else's, or not found. Never reveal another artist's track.
	| { kind: 'other' };

export async function findIsrcOwner(isrc: string, artistId: string): Promise<IsrcOwner> {
	const { data: existing } = await supabase
		.from(TABLES.tracks)
		.select('id, title, artist_id')
		.eq('isrc', isrc)
		.maybeSingle();

	return existing && existing.artist_id === artistId
		? { kind: 'own', trackId: existing.id, title: existing.title }
		: { kind: 'other' };
}

export const ISRC_TAKEN_MESSAGE =
	'This ISRC is already registered on Soli. Contact us if you think that is a mistake.';
