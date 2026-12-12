import { createApi } from '#lib/utils/api.js';
import { error } from '@sveltejs/kit';

export const load = async ({ fetch, params }) => {
	const release = await createApi(fetch).release(params.slug);

	if (!release) error(404, 'Release not found');

	return {
		release
	};
};
