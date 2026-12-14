import { handlePostgrestQuery, supabase } from '$lib/server/supabase';
import { TABLES } from '@soli/shared/config';
import type { CollectionHydrated } from '@soli/shared/types';
import { requireSelf } from '$lib/server/auth';
import type { RequestHandler } from '@sveltejs/kit';

// A listener's collections are theirs alone to read.
export const GET: RequestHandler = async ({ request, params }) => {
	await requireSelf(request, params.slug);
	return handlePostgrestQuery<CollectionHydrated[]>(
		async () => supabase.from(TABLES.collectionsRich).select('*').eq('user_id', params.slug),
		{ errorMessage: 'Failed to fetch collections' }
	);
};
