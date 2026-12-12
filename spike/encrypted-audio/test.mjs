// Node check of the browser module: node test.mjs <input.mp3> <trackId>  (server must be running)
import { readFileSync } from 'node:fs';
import { encryptMp3ToHls } from './mp3-hls.js';

const [input, track] = process.argv.slice(2);
const base = 'http://localhost:8787';
const { keyHex, files } = await encryptMp3ToHls(new Uint8Array(readFileSync(input)), {
	keyUrl: `${base}/key/${track}`
});
for (const f of files) await fetch(`${base}/store/${track}/${f.name}`, { method: 'PUT', body: f.bytes });
await fetch(`${base}/keys/${track}`, { method: 'PUT', body: keyHex });
console.log(`published ${files.length - 1} segments`);
