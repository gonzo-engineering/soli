import { createApi } from '$lib/utils/api';
import { uniqueGenres } from '$lib/utils/releases';

export const load = async ({ fetch }) => ({
	genres: uniqueGenres(await createApi(fetch).releases())
});
