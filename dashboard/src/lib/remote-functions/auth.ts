import { getRequestEvent } from '$app/server';

export const requireAuth = () => {
	const { locals } = getRequestEvent();

	if (!locals.user) {
		throw new Error('User is not authenticated');
	}

	return locals.user;
};
