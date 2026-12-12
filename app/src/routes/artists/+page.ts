import { createApi } from '$lib/utils/api';
import { withReleases } from '$lib/utils/releases';

export const load = async ({ fetch }) => {
	const api = createApi(fetch);
	const [artists, releases] = await Promise.all([api.artists(), api.releases()]);

	return { artists: withReleases(artists, releases) };
};
