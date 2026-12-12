import { TABLES } from '@soli/shared/config';
import { handlePostgrestQuery, supabase } from '$lib/server/supabase';
import type { ArtistHydrated } from '@soli/shared/types';
import { pinata } from '$lib/server/pinata';
import { rejectOversizeImage } from '$lib/server/images';
import type { RequestHandler } from '@sveltejs/kit';

export const GET: RequestHandler = async ({ params }) => {
	return handlePostgrestQuery<ArtistHydrated>(
		async () => await supabase.from(TABLES.artistsRich).select().eq('id', params.slug).single(),
		{ errorMessage: 'Failed to fetch artist' }
	);
};

export const PATCH: RequestHandler = async ({ request, params }) => {
	const formData = await request.formData();

	const artistImageNew = formData.get('artistImageNew') as File;
	const artistName = formData.get('artistName') as string;
	const artistBio = formData.get('artistBio') as string;
	const artistWebsite = formData.get('artistWebsite') as string;
	const artistLinks = JSON.parse((formData.get('artistLinks') as string) || '[]') as string[];

	let imageCid: string | undefined;

	if (artistImageNew && artistImageNew.size > 0) {
		const oversize = rejectOversizeImage(artistImageNew);
		if (oversize) return oversize;

		const pinataFileName = `${artistName} profile image`;
		const upload = await pinata.upload.public
			.file(artistImageNew)
			.name(pinataFileName)
			.group(import.meta.env.PINATA_ARTIST_IMAGES_GROUP);

		if (!upload || !upload.cid) {
			console.error('Error uploading artist image to Pinata:', upload);
		}
		// TODO: Delete old artist image if it exists
		imageCid = upload.cid;
	}

	const { error } = await supabase
		.from(TABLES.artists)
		.update({
			name: artistName,
			bio: artistBio,
			website_url: artistWebsite,
			image_ipfs_cid: imageCid,
			links: artistLinks
		})
		.eq('id', params.slug);
	if (error) {
		return Response.json({ error: 'Failed to update artist details' }, { status: 500 });
	}
	return Response.json({ success: true });
};
