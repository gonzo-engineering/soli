import { TABLES } from '@soli/shared/config';
import { rejectNonArtistMember } from './auth';
import { supabase } from './supabase';

// For routes where an artist's member acts on one of its releases: checks the release exists and
// the caller belongs to its artist. Returns the artist id, or a response to send straight back.
export const loadReleaseForMember = async (
	userId: string,
	releaseId: string
): Promise<{ artistId: string } | { response: Response }> => {
	const { data: release, error } = await supabase
		.from(TABLES.releases)
		.select('artist_id')
		.eq('id', releaseId)
		.maybeSingle();
	if (error) {
		console.error('Error loading release:', error);
		return { response: Response.json({ error: 'Failed to load release' }, { status: 500 }) };
	}
	if (!release) return { response: Response.json({ error: 'Release not found' }, { status: 404 }) };

	const rejection = await rejectNonArtistMember(userId, release.artist_id);
	if (rejection) return { response: rejection };
	return { artistId: release.artist_id };
};
