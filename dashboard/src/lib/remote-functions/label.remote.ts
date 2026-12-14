import { form } from '$app/server';
import { createAuthedApi } from '$lib/server/api';
import { imageFile } from '$lib/schemas';
import * as z from 'zod';

const LabelDetailsForm = z.object({
	labelId: z.string(),
	labelName: z.string().min(1),
	labelImageNew: imageFile.optional(),
	labelDescription: z.string().max(1000).optional(),
	labelWebsite: z.string().optional(),
	labelLinks: z.string().optional()
});

export const updateLabelDetails = form(LabelDetailsForm, async (data) => {
	const formData = new FormData();
	if (data.labelImageNew) {
		formData.append('labelImageNew', data.labelImageNew);
	}
	formData.append('labelName', data.labelName);
	formData.append('labelId', data.labelId);
	formData.append('labelDescription', data.labelDescription || '');
	formData.append('labelWebsite', data.labelWebsite || '');
	formData.append('labelLinks', data.labelLinks || '[]');
	await createAuthedApi().updateLabel(data.labelId, formData);
});
