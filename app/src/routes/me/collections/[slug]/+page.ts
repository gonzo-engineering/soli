import { createApi } from '#lib/utils/api.js';
import { error } from '@sveltejs/kit';

export const load = async ({ fetch, params }) => {
	const collection = await createApi(fetch).collection(params.slug);

	if (!collection) error(404, 'Collection not found');

	return {
		collection
	};
};
