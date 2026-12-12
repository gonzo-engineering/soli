import { createApi } from '#lib/utils/api.js';

export const load = async ({ fetch }) => ({
	releases: await createApi(fetch).releases()
});
