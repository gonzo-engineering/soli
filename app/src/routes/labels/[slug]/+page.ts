import { createApi } from '#lib/utils/api.js';
import { error } from '@sveltejs/kit';

export const load = async ({ fetch, params }) => {
	const api = createApi(fetch);
	const [label, artists] = await Promise.all([api.label(params.slug), api.artists()]);

	if (!label) error(404, 'Label not found');

	return {
		label,
		artists: artists.filter((artist) => artist.label_id === params.slug)
	};
};
