import { TABLES } from '@soli/shared/config';
import { isUuid } from '@soli/shared/utils';
import { error } from '@sveltejs/kit';
import { supabase } from './supabase';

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

export const userIsLabelMember = async (userId: string, labelId: string) => {
	const { data, error: queryError } = await supabase
		.from(TABLES.labelMembers)
		.select('user_id')
		.eq('user_id', userId)
		.eq('label_id', labelId)
		.maybeSingle();
	if (queryError) {
		console.error('Error checking label membership:', queryError);
		error(500, 'Could not check label membership');
	}
	return data !== null;
};

// For routes that act on an artist: null if the caller belongs to it, otherwise the response to
// send straight back.
export const rejectNonArtistMember = async (userId: string, artistId: string) =>
	(await userIsArtistMember(userId, artistId))
		? null
		: Response.json({ error: 'Not a member of this artist' }, { status: 403 });

export const rejectNonLabelMember = async (userId: string, labelId: string) =>
	(await userIsLabelMember(userId, labelId))
		? null
		: Response.json({ error: 'Not a member of this label' }, { status: 403 });

// For routes under /users/[slug]/…: the caller must be that user. A listener's library (likes,
// follows, collections, mixtapes) is theirs alone, to read and to change.
export const requireSelf = async (request: Request, userId: string | undefined) => {
	const user = await requireUser(request);
	if (user.id !== userId) error(403, 'You can only use your own account');
	return user;
};

// For routes acting on one of a listener's own collections or mixtapes: null if it is theirs,
// otherwise the response to send straight back. Someone else's reads as "not found".
export const rejectUnlessOwner = async (
	table: string,
	id: string | undefined,
	userId: string
): Promise<Response | null> => {
	if (!isUuid(id)) return Response.json({ error: 'Invalid ID' }, { status: 400 });
	const { data, error: queryError } = await supabase
		.from(table)
		.select('id')
		.eq('id', id)
		.eq('user_id', userId)
		.maybeSingle();
	if (queryError) {
		console.error(`Error checking ownership in ${table}:`, queryError);
		return Response.json({ error: 'Failed to check ownership' }, { status: 500 });
	}
	return data ? null : Response.json({ error: 'Not found' }, { status: 404 });
};
