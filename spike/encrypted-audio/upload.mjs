// Usage: PINATA_JWT=... PINATA_GATEWAY=your-gateway.mypinata.cloud node upload.mjs <trackId>
// Pins the encrypted playlist + segments as one IPFS directory. The key is never uploaded.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PinataSDK } from 'pinata';

const here = dirname(fileURLToPath(import.meta.url));
const trackId = process.argv[2];
if (!trackId) throw new Error('Usage: node upload.mjs <trackId>');
if (!process.env.PINATA_JWT || !process.env.PINATA_GATEWAY) {
	throw new Error('Set PINATA_JWT and PINATA_GATEWAY in your shell (not committed anywhere)');
}

const pinata = new PinataSDK({
	pinataJwt: process.env.PINATA_JWT,
	pinataGateway: process.env.PINATA_GATEWAY
});

const dir = join(here, 'out', trackId);
// A shared path prefix makes IPFS treat the files as one directory, so the playlist's
// relative segment URLs resolve under the same CID.
const files = readdirSync(dir).map(
	(name) =>
		new File([readFileSync(join(dir, name))], `${trackId}/${name}`, {
			type: name.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : 'video/mp2t'
		})
);

const upload = await pinata.upload.public.fileArray(files).name(`spike-${trackId}`);
console.log('Directory CID:', upload.cid);
console.log(
	`Playlist: https://${process.env.PINATA_GATEWAY}/ipfs/${upload.cid}/index.m3u8\n` +
		`Test it: http://localhost:8787/?src=<that URL>&track=${trackId}`
);
