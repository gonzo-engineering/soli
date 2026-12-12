import { createApi } from '#lib/utils/api.js';
import { error } from '@sveltejs/kit';

export const load = async ({ params, fetch }) => {
	const artist = await createApi(fetch).artist(params.slug);

	if (!artist) error(404, 'Artist not found');

	return {
		artist
	};
};
