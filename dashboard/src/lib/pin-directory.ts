// Sends a folder of files to IPFS through a one-time Pinata signed URL (see the API's
// POST /tracks/[slug]/pin-url). The URL carries the permission, so no credentials are
// involved, and sending no custom headers keeps this a simple cross-origin request.
// The shared path prefix makes IPFS treat the files as one directory, so the playlist's
// relative segment names resolve under the same CID.

export type PinFile = { name: string; bytes: Uint8Array; type: string };

export const pinDirectory = async (
	signedUrl: string,
	folder: string,
	files: PinFile[]
): Promise<string> => {
	const body = new FormData();
	for (const file of files) {
		const blob = new Blob([file.bytes as BlobPart], { type: file.type });
		body.append('file', blob, `${folder}/${file.name}`);
	}
	body.append('network', 'public');
	body.append('name', folder);

	const response = await fetch(signedUrl, { method: 'POST', body });
	if (!response.ok) {
		throw new Error(`Pinning failed (${response.status})`);
	}
	const { data } = await response.json();
	if (typeof data?.cid !== 'string') throw new Error('Pinning did not return a CID');
	return data.cid;
};
