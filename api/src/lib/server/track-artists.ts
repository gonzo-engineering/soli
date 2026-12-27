import { TABLES } from '@soli/shared/config';
import type { TrackArtistStatus } from '@soli/shared/types';
import { rejectNonArtistMember } from './auth';
import { supabase } from './supabase';

export const FOREIGN_KEY_VIOLATION = '23503';
export const CHECK_VIOLATION = '23514';

export const loadCreditForCreditedMember = async (
	userId: string,
	trackId: string,
	artistId: string
): Promise<{ status: TrackArtistStatus } | { response: Response }> => {
	const rejection = await rejectNonArtistMember(userId, artistId);
	if (rejection) return { response: rejection };

	const { data, error } = await supabase
		.from(TABLES.trackArtists)
		.select('status')
		.eq('track_id', trackId)
		.eq('artist_id', artistId)
		.maybeSingle();
	if (error) {
		console.error('Error loading track credit:', error);
		return { response: Response.json({ error: 'Failed to load the credit' }, { status: 500 }) };
	}
	if (!data) return { response: Response.json({ error: 'Credit not found' }, { status: 404 }) };
	return { status: data.status };
};
