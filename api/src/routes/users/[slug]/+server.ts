import { PAY_PER_STREAM_MAX, PAY_PER_STREAM_MIN, TABLES } from '@soli/shared/config';
import type { Listener } from '@soli/shared/types';
import { requireUser } from '$lib/server/auth';
import { supabase } from '$lib/server/supabase';
import type { RequestHandler } from '@sveltejs/kit';

const getUser = async (id: string): Promise<Listener | null> => {
	const { data } = await supabase
		.from(TABLES.users)
		.select(`id, first_name, tokens_balance, pay_per_stream`)
		.eq('id', id)
		.single();
	return data;
};

// A listener's profile includes their balance, so only they can read it.
export const GET: RequestHandler = async ({ request, params }) => {
	const user = await requireUser(request);

	if (user.id !== params.slug) {
		return Response.json({ error: 'You can only read your own account' }, { status: 403 });
	}

	const profile = await getUser(user.id);

	if (!profile) {
		return Response.json({ error: 'User not found' }, { status: 404 });
	}

	return Response.json(profile);
};

// Changes the signed-in listener's own account. Nobody can change anyone else's.
export const PATCH: RequestHandler = async ({ request, params }) => {
	const user = await requireUser(request);

	if (user.id !== params.slug) {
		return Response.json({ error: 'You can only change your own account' }, { status: 403 });
	}

	const { updateProfileInfo } = await request.json().catch(() => ({}));

	if (updateProfileInfo) {
		const { first_name, pay_per_stream } = updateProfileInfo;
		if (typeof first_name !== 'string' || !first_name.trim()) {
			return Response.json({ error: 'A first name is required' }, { status: 400 });
		}
		if (
			typeof pay_per_stream !== 'number' ||
			!Number.isFinite(pay_per_stream) ||
			pay_per_stream < PAY_PER_STREAM_MIN ||
			pay_per_stream > PAY_PER_STREAM_MAX
		) {
			return Response.json(
				{ error: `Pay per stream must be between ${PAY_PER_STREAM_MIN} and ${PAY_PER_STREAM_MAX}` },
				{ status: 400 }
			);
		}

		const { error } = await supabase
			.from(TABLES.users)
			.update({
				first_name: first_name.trim(),
				pay_per_stream,
				updated_at: new Date()
			})
			.eq('id', user.id);

		if (error) {
			console.error('Error updating user profile:', error);
			return Response.json({ error: 'Failed to update user profile' }, { status: 500 });
		}

		return Response.json({ message: 'User profile updated successfully' });
	}

	return Response.json({ error: 'Invalid request' }, { status: 400 });
};
