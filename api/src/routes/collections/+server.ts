import { supabase } from '$lib/server/supabase';
import { TABLES } from '@soli/shared/config';
import type { RequestHandler } from '@sveltejs/kit';

export const POST: RequestHandler = async ({ request }) => {
	const { userId, name, description } = await request.json();

	if (!name) {
		return Response.json({ error: 'Missing collection name' }, { status: 400 });
	}

	const { error } = await supabase
		.from(TABLES.collections)
		.insert({ user_id: userId, name, description });

	if (error) {
		return Response.json({ error: 'Failed to create collection' }, { status: 500 });
	}

	return Response.json({ success: true });
};
