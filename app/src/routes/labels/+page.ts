import { createApi } from '#lib/utils/api.js';

export const load = async ({ fetch }) => ({
	labels: await createApi(fetch).labels()
});
