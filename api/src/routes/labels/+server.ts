import { TABLES } from '@soli/shared/config';
import { handlePostgrestQuery, supabase } from '$lib/server/supabase';
import { cachePublicResponse } from '$lib/server/cache';
import type { Artist } from '@soli/shared/types';
import type { RequestHandler } from '@sveltejs/kit';

export const GET: RequestHandler = async () => {
	return cachePublicResponse(
		await handlePostgrestQuery<Artist[]>(async () => await supabase.from(TABLES.labels).select(), {
			transform: (data) => data.sort((a, b) => a.name.localeCompare(b.name))
		})
	);
};
