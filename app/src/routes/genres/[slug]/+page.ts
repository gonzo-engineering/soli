import { createApi } from '#lib/utils/api.js';
import { uniqueGenres } from '#lib/utils/releases.js';
import { error } from '@sveltejs/kit';

export const load = async ({ params, fetch }) => {
	const releases = await createApi(fetch).releases();

	if (!uniqueGenres(releases).includes(params.slug)) error(404, 'Genre not found');

	return {
		genre: params.slug,
		genreReleases: releases.filter((release) => release.genres?.includes(params.slug))
	};
};
