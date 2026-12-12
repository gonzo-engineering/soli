import { createApi } from '#lib/utils/api.js';
import { error } from '@sveltejs/kit';

export const load = async ({ fetch, params }) => {
	const mixtape = await createApi(fetch).mixtape(params.slug);

	if (!mixtape) error(404, 'Mixtape not found');

	return {
		mixtape
	};
};
