import { imageSizeProblem } from '@soli/shared/utils';

// A 413 response if the image is over the size limit, otherwise null
export const rejectOversizeImage = (file: File | null | undefined) => {
	const problem = imageSizeProblem(file);
	return problem ? Response.json({ error: problem }, { status: 413 }) : null;
};
