// Usage: node server.mjs
// Local stand-in for the platform: serves the test page, serves local HLS output,
// and is the ONLY thing that can release a track key. Each key release costs a token
// and is logged, so the server's count is authoritative (the client reports nothing).
import { createServer } from 'node:http';
import {
	appendFileSync,
	createReadStream,
	existsSync,
	mkdirSync,
	readFileSync,
	statSync,
	writeFileSync
} from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const PORT = 8787;
const balances = new Map(); // userId -> tokens (demo: 5 each)
const TYPES = {
	'.js': 'text/javascript',
	'.mp3': 'audio/mpeg',
	'.m3u8': 'application/vnd.apple.mpegurl',
	'.ts': 'video/mp2t',
	'.html': 'text/html'
};

const cors = {
	'access-control-allow-origin': '*',
	'access-control-allow-headers': '*',
	'access-control-allow-methods': '*'
};

process.on('uncaughtException', (err) => console.error('Uncaught:', err));

createServer((req, res) => {
	const url = new URL(req.url, `http://localhost:${PORT}`);
	if (req.method === 'OPTIONS') return res.writeHead(204, cors).end();

	// Key release: this is where auth, payment and stream logging would live.
	const keyMatch = url.pathname.match(/^\/key\/([\w-]+)$/);
	if (keyMatch) {
		const trackId = keyMatch[1];
		const user = url.searchParams.get('user') ?? 'demo-user'; // real version: session cookie / JWT
		const keys = existsSync(join(here, 'keys.json'))
			? JSON.parse(readFileSync(join(here, 'keys.json'), 'utf8'))
			: {};
		if (!keys[trackId]) return res.writeHead(404, cors).end('Unknown track');

		const balance = balances.get(user) ?? 5;
		if (balance < 1) return res.writeHead(402, cors).end('Out of tokens');
		balances.set(user, balance - 1);

		appendFileSync(
			join(here, 'streams.json'),
			JSON.stringify({ user, trackId, tokens: 1, at: new Date().toISOString() }) + '\n'
		);
		console.log(`key released: ${trackId} -> ${user} (balance now ${balance - 1})`);
		return res
			.writeHead(200, { ...cors, 'content-type': 'application/octet-stream' })
			.end(Buffer.from(keys[trackId], 'hex'));
	}

	// Spike-only writes, standing in for "pin to IPFS" and "hand the key to the platform".
	// Real version: signed upload to a pinning service / own node, and an authed API route.
	const storeMatch = url.pathname.match(/^\/store\/([\w-]+)\/([\w.-]+)$/);
	const keyPut = url.pathname.match(/^\/keys\/([\w-]+)$/);
	if (req.method === 'PUT' && (storeMatch || keyPut)) {
		const chunks = [];
		req.on('data', (c) => chunks.push(c));
		req.on('end', () => {
			try {
				const body = Buffer.concat(chunks);
				if (storeMatch) {
					const dir = join(here, 'out', storeMatch[1]);
					mkdirSync(dir, { recursive: true });
					writeFileSync(join(dir, storeMatch[2]), body);
				} else {
					const hex = body.toString('utf8');
					if (!/^[0-9a-f]{32}$/.test(hex)) return res.writeHead(400, cors).end('Bad key');
					const path = join(here, 'keys.json');
					const keys = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
					keys[keyPut[1]] = hex;
					writeFileSync(path, JSON.stringify(keys, null, 2));
				}
				res.writeHead(204, cors).end();
			} catch (err) {
				console.error('PUT failed:', err);
				res.writeHead(500, cors).end('Write failed');
			}
		});
		return;
	}

	// Static: test page at /, local HLS output at /hls/<trackId>/...
	let file;
	if (url.pathname === '/') file = join(here, 'player.html');
	else if (url.pathname === '/maker') file = join(here, 'maker.html');
	else if (url.pathname === '/lib/mp3-hls.js') file = join(here, 'mp3-hls.js');
	else if (url.pathname.startsWith('/hls/'))
		file = join(here, 'out', normalize(url.pathname.slice(5)));
	if (!file || !file.startsWith(here) || !existsSync(file) || !statSync(file).isFile()) {
		return res.writeHead(404, cors).end('Not found');
	}
	const ext = file.slice(file.lastIndexOf('.'));
	res.writeHead(200, { ...cors, 'content-type': TYPES[ext] ?? 'application/octet-stream' });
	createReadStream(file).pipe(res);
}).listen(PORT, () => console.log(`Spike server on http://localhost:${PORT}`));
