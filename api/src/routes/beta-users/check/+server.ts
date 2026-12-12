import { TABLES } from '@soli/shared/config';
import { supabase } from '$lib/server/supabase';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
	const { email } = await request.json();

	if (typeof email !== 'string' || !email.trim()) {
		return Response.json({ error: 'Missing email' }, { status: 400 });
	}

	const { data, error } = await supabase
		.from(TABLES.betaUsers)
		.select('email')
		.eq('email', email.trim().toLowerCase())
		.maybeSingle();

	if (error) {
		console.error('Error checking beta list:', error);
		return Response.json({ error: 'Failed to check beta list' }, { status: 500 });
	}

	return Response.json({ allowed: data !== null });
};
