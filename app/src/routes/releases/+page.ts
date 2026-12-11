import { createApi } from '$lib/utils/api';

export const load = async ({ fetch }) => ({
	releases: await createApi(fetch).releases()
});
