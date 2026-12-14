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

export const GET: RequestHandler = async ({ params }) => {
	const maybeUserID = params.slug;

	if (!maybeUserID) {
		return Response.json({ error: 'User ID is required' }, { status: 400 });
	}

	const profile = await getUser(maybeUserID);

	if (!profile) {
		return Response.json({ error: 'User not found' }, { status: 404 });
	}

	return Response.json(profile);
};

const MAX_CHARGE_ATTEMPTS = 5;

// Takes tokens off a balance without ever taking it below zero. The database can't be asked for
// "subtract x if there's enough" in one statement from here, so this reads the balance and only
// writes if it hasn't changed since (compare-and-swap), looking again if another charge got in first.
const chargeTokens = async (userId: string, amount: number) => {
	for (let attempt = 0; attempt < MAX_CHARGE_ATTEMPTS; attempt++) {
		const profile = await getUser(userId);
		if (!profile) return Response.json({ error: 'User not found' }, { status: 404 });

		if (profile.tokens_balance < amount) {
			return Response.json({ error: 'Not enough tokens' }, { status: 402 });
		}

		const newBalance = profile.tokens_balance - amount;
		const { data, error } = await supabase
			.from(TABLES.users)
			.update({ tokens_balance: newBalance, updated_at: new Date() })
			.eq('id', userId)
			.eq('tokens_balance', profile.tokens_balance)
			.select('tokens_balance');

		if (error) {
			console.error('Error charging tokens:', error);
			return Response.json({ error: 'Failed to update user balance' }, { status: 500 });
		}
		if (data && data.length > 0) {
			return Response.json({ message: 'User balance updated successfully.', balance: newBalance });
		}
		// The balance changed between the read and the write. Go round again with the new figure.
	}

	return Response.json({ error: 'Balance is changing too quickly, try again' }, { status: 409 });
};

// Changes the signed-in listener's own account. Nobody can change anyone else's.
export const PATCH: RequestHandler = async ({ request, params }) => {
	const user = await requireUser(request);

	if (user.id !== params.slug) {
		return Response.json({ error: 'You can only change your own account' }, { status: 403 });
	}

	const { balanceChange, updateProfileInfo } = await request.json().catch(() => ({}));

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

	if (balanceChange !== undefined) {
		// Top-ups are credited by the Stripe checkout flow, never from here, so this route only
		// ever takes tokens away.
		if (
			typeof balanceChange !== 'number' ||
			!Number.isFinite(balanceChange) ||
			balanceChange >= 0
		) {
			return Response.json({ error: 'balanceChange must be a negative number' }, { status: 400 });
		}
		return chargeTokens(user.id, -balanceChange);
	}

	return Response.json({ error: 'Invalid request' }, { status: 400 });
};
