import { TABLES } from '@soli/shared/config';
import { handlePostgrestQuery, supabase } from '$lib/server/supabase';
import { cachePublicResponse } from '$lib/server/cache';
import type { Artist } from '@soli/shared/types';
import type { RequestHandler } from '@sveltejs/kit';

// Explicit list: never expose stripe_account_id or pinata_group_id publicly
const PUBLIC_ARTIST_COLUMNS = 'id, name, bio, website_url, links, image_ipfs_cid, label_id';

export const GET: RequestHandler = async () => {
	return cachePublicResponse(
		await handlePostgrestQuery<Artist[]>(
			async () => await supabase.from(TABLES.artists).select(PUBLIC_ARTIST_COLUMNS),
			{
				transform: (data) => data.sort((a, b) => a.name.localeCompare(b.name))
			}
		)
	);
};
