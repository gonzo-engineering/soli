import { createApi } from '$lib/utils/api';

export const load = async ({ fetch }) => {
	const api = createApi(fetch);
	const artists = await api.artists();

	return { artists };
};
