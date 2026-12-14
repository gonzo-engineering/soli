import { pinata } from '$lib/server/pinata';
import { rejectOversizeImage } from '$lib/server/images';
import { rejectNonLabelMember, requireUser } from '$lib/server/auth';
import { isUuid } from '@soli/shared/utils';
import { handlePostgrestQuery, supabase } from '$lib/server/supabase';
import { TABLES } from '@soli/shared/config';
import type { Label } from '@soli/shared/types';
import type { RequestHandler } from '@sveltejs/kit';

export const GET: RequestHandler = async ({ params }) => {
	return handlePostgrestQuery<Label>(
		async () => await supabase.from(TABLES.labelsRich).select().eq('id', params.slug).single(),
		{ errorMessage: 'Failed to fetch label' }
	);
};

// Only a member of the label may edit it.
export const PATCH: RequestHandler = async ({ request, params }) => {
	const user = await requireUser(request);
	if (!isUuid(params.slug)) return Response.json({ error: 'Invalid label ID' }, { status: 400 });
	const rejection = await rejectNonLabelMember(user.id, params.slug);
	if (rejection) return rejection;

	const formData = await request.formData();

	const labelImageNew = formData.get('labelImageNew') as File;
	const labelName = formData.get('labelName') as string;
	const labelDescription = formData.get('labelDescription') as string;
	const labelWebsite = formData.get('labelWebsite') as string;
	const labelLinks = JSON.parse((formData.get('labelLinks') as string) || '[]') as string[];

	let imageCid: string | undefined;

	if (labelImageNew && labelImageNew.size > 0) {
		const oversize = rejectOversizeImage(labelImageNew);
		if (oversize) return oversize;

		const pinataFileName = `${labelName} profile image`;
		const upload = await pinata.upload.public
			.file(labelImageNew)
			.name(pinataFileName)
			.group(import.meta.env.PINATA_LABEL_IMAGES_GROUP);

		if (!upload || !upload.cid) {
			console.error('Error uploading label image to Pinata:', upload);
		}
		// TODO: Delete old label image if it exists
		imageCid = upload.cid;
	}

	const { error } = await supabase
		.from(TABLES.labels)
		.update({
			name: labelName,
			description: labelDescription,
			website_url: labelWebsite,
			image_cid: imageCid,
			links: labelLinks
		})
		.eq('id', params.slug);
	if (error) {
		return Response.json({ error: 'Failed to update label details' }, { status: 500 });
	}
	return Response.json({ success: true });
};
