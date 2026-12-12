import type { ReadRange } from '@soli/shared/audio';

// Reads a byte range of a stored file over a short-lived signed URL, without downloading all
// of it. Also reports the file's total size, taken from the first response.
export const rangeReader = (url: string) => {
	let totalBytes: number | null = null;

	const read: ReadRange = async (start, end) => {
		const response = await fetch(url, { headers: { range: `bytes=${start}-${end - 1}` } });
		if (response.status === 416) return new Uint8Array(0); // range starts past the end
		if (!response.ok || !response.body) throw new Error(`Storage read failed (${response.status})`);

		const contentRange = response.headers.get('content-range'); // "bytes 0-9/12345"
		const total = contentRange?.split('/')[1] ?? response.headers.get('content-length');
		if (totalBytes === null && total && /^\d+$/.test(total)) totalBytes = Number(total);

		// A server that ignores Range sends the whole file from byte 0: take only what we need.
		const skip = response.status === 206 ? 0 : start;
		const wanted = skip + (end - start);
		const chunks: Uint8Array[] = [];
		let received = 0;
		const reader = response.body.getReader();
		while (received < wanted) {
			const { done, value } = await reader.read();
			if (done) break;
			chunks.push(value);
			received += value.length;
		}
		await reader.cancel().catch(() => {});

		const all = new Uint8Array(received);
		let offset = 0;
		for (const chunk of chunks) {
			all.set(chunk, offset);
			offset += chunk.length;
		}
		return all.slice(skip, wanted);
	};

	return { read, totalBytes: () => totalBytes };
};
