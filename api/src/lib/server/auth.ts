import { TABLES } from '@soli/shared/config';
import { error } from '@sveltejs/kit';
import { supabase } from './supabase';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string =>
	typeof value === 'string' && UUID.test(value);

/**
 * Identify the caller from their Supabase access token (`Authorization: Bearer <jwt>`).
 * Supabase validates the token, so identity can't be claimed in a request body.
 */
export const requireUser = async (request: Request) => {
	const header = request.headers.get('authorization');
	const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : '';
	if (!token) error(401, 'Missing access token');

	const { data, error: authError } = await supabase.auth.getUser(token);
	if (authError || !data.user) error(401, 'Invalid access token');
	return data.user;
};

export const userIsArtistMember = async (userId: string, artistId: string) => {
	const { data, error: queryError } = await supabase
		.from(TABLES.artistMembers)
		.select('user_id')
		.eq('user_id', userId)
		.eq('artist_id', artistId)
		.maybeSingle();
	if (queryError) {
		console.error('Error checking artist membership:', queryError);
		error(500, 'Could not check artist membership');
	}
	return data !== null;
};
