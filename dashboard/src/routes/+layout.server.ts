import type { LayoutServerLoad } from './$types';
import { createApi } from '#lib/server/api.js';

export const load: LayoutServerLoad = async ({ locals: { safeGetSession }, cookies, fetch }) => {
	const { session, user } = await safeGetSession();

	if (!session || !user) {
		return {
			session,
			user,
			cookies: cookies.getAll(),
			artists: [],
			songs: [],
			streams: []
		};
	}

	const api = createApi(fetch);
	const [connectedArtists, connectedLabels] = await Promise.all([
		api.user.artists(session.user.id),
		api.user.labels(session.user.id)
	]);

	connectedArtists.sort((a, b) => a.name.localeCompare(b.name));

	return {
		session,
		user,
		cookies: cookies.getAll(),
		artists: connectedArtists,
		labels: connectedLabels
	};
};
