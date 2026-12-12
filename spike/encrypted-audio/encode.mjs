// Usage: node encode.mjs <input-audio> [trackId]
// Encodes audio to AES-128 encrypted HLS segments in out/<trackId>/ and stores the
// track's key in keys.json (this stands in for the platform's key store).
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const [input, trackId = randomUUID()] = process.argv.slice(2);
if (!input) {
	console.error('Usage: node encode.mjs <input-audio> [trackId]');
	process.exit(1);
}

try {
	execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
} catch {
	console.error('ffmpeg not found. Install it first, e.g. `brew install ffmpeg`.');
	process.exit(1);
}

const KEY_BASE = process.env.KEY_BASE ?? 'http://localhost:8787/key';
const outDir = join(here, 'out', trackId);
mkdirSync(outDir, { recursive: true });

// 16-byte AES-128 key. The key file stays out of the output dir so it is never uploaded.
const key = randomBytes(16);
const keyFile = join(here, 'out', `${trackId}.key`);
writeFileSync(keyFile, key);

// ffmpeg key info: line 1 = URI written into the playlist, line 2 = local key file.
const keyInfo = join(here, 'out', `${trackId}.keyinfo`);
writeFileSync(keyInfo, `${KEY_BASE}/${trackId}\n${keyFile}\n`);

execFileSync(
	'ffmpeg',
	[
		'-y',
		'-i',
		resolve(input),
		'-vn',
		'-c:a',
		'aac',
		'-b:a',
		'128k',
		'-f',
		'hls',
		'-hls_time',
		'6',
		'-hls_playlist_type',
		'vod',
		'-hls_key_info_file',
		keyInfo,
		'-hls_segment_filename',
		join(outDir, 'seg_%03d.ts'),
		join(outDir, 'index.m3u8')
	],
	{ stdio: 'inherit' }
);

const keysPath = join(here, 'keys.json');
const keys = existsSync(keysPath) ? JSON.parse(readFileSync(keysPath, 'utf8')) : {};
keys[trackId] = key.toString('hex');
writeFileSync(keysPath, JSON.stringify(keys, null, 2));

console.log(`\nEncoded ${trackId}\n  playlist: out/${trackId}/index.m3u8`);
console.log(`  local test: http://localhost:8787/?track=${trackId}`);
