import { supabase } from '$lib/server/supabase';
import { TABLES } from '@soli/shared/config';
import { requireUser } from '$lib/server/auth';
import type { RequestHandler } from '@sveltejs/kit';

// Creates a collection for the signed-in listener.
export const POST: RequestHandler = async ({ request }) => {
	const user = await requireUser(request);
	const { name, description } = await request.json().catch(() => ({}));

	if (!name) {
		return Response.json({ error: 'Missing collection name' }, { status: 400 });
	}

	const { error } = await supabase
		.from(TABLES.collections)
		.insert({ user_id: user.id, name, description });

	if (error) {
		return Response.json({ error: 'Failed to create collection' }, { status: 500 });
	}

	return Response.json({ success: true });
};
