import { imageSizeProblem } from '@soli/shared/utils';
import * as z from 'zod';

// An uploaded image that is within the size limit
export const imageFile = z.instanceof(File).superRefine((file, ctx) => {
	const problem = imageSizeProblem(file);
	if (problem) ctx.addIssue({ code: 'custom', message: problem });
});
