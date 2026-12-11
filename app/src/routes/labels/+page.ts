import { createApi } from '$lib/utils/api';

export const load = async ({ fetch }) => ({
	labels: await createApi(fetch).labels()
});
