import { createApi } from '$lib/utils/api';

export const load = async ({ fetch }) => {
	const api = createApi(fetch);
	const [artists, releases] = await Promise.all([api.artists(), api.releases()]);

	return {
		artists: artists.filter((artist) => releases.some((release) => release.artist_id === artist.id))
	};
};
