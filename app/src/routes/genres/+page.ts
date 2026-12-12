import { createApi } from '#lib/utils/api.js';
import { uniqueGenres } from '#lib/utils/releases.js';

export const load = async ({ fetch }) => ({
	genres: uniqueGenres(await createApi(fetch).releases())
});
