import { TABLES, TRACK_UPLOAD_MAX_BYTES } from '@soli/shared/config';
import { sniffMp3 } from '@soli/shared/audio';
import { rangeReader } from '$lib/server/range-reader';
import { supabase } from '$lib/server/supabase';
import { json, type RequestHandler } from '@sveltejs/kit';

const BUCKET = 'tracks';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Called by the dashboard once a file has been uploaded. Uploads go straight from the browser
// to storage, so this is where the API looks at what actually arrived: it must be an MP3 and
// within the size limit. Anything else is deleted along with its track row.
export const POST: RequestHandler = async ({ params }) => {
	if (!UUID.test(params.slug ?? '')) return json({ error: 'Invalid track' }, { status: 400 });
	const path = `${params.slug}.mp3`;

	const reject = async (error: string) => {
		await supabase.storage.from(BUCKET).remove([path]);
		await supabase.from(TABLES.tracks).delete().eq('id', params.slug);
		return json({ error }, { status: 422 });
	};

	const { data: signed, error: signError } = await supabase.storage
		.from(BUCKET)
		.createSignedUrl(path, 60);
	if (signError || !signed) return reject('The uploaded file could not be found');

	const reader = rangeReader(signed.signedUrl);
	let isMp3: boolean;
	try {
		isMp3 = await sniffMp3(reader.read);
	} catch (err) {
		console.error('Error reading uploaded track:', err);
		return reject('The uploaded file could not be read');
	}

	const bytes = reader.totalBytes();
	if (bytes !== null && bytes > TRACK_UPLOAD_MAX_BYTES) {
		const limitMb = Math.round(TRACK_UPLOAD_MAX_BYTES / 1024 / 1024);
		return reject(`Track is too large (limit is ${limitMb} MB)`);
	}
	if (!isMp3) return reject('Only MP3 files can be uploaded');

	return json({ success: true, bytes });
};
