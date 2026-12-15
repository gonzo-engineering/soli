import { build, files, version } from '$service-worker';
import { PUBLIC_GATEWAY_URL } from '$env/static/public';

// Create a unique cache name for this deployment
const CACHE = `cache-${version}`;

// Gateway images get their own cache. A CID's content never changes, so a stored image is always
// right, and the name is deliberately not tied to the build so deploys don't wipe it.
const IMAGE_CACHE = 'gateway-images';
// Cache API has no size query, so cap by count: oldest entries go first. At the three standard
// widths (about 15-400 KB each) this stays well under 100 MB.
const MAX_CACHED_IMAGES = 500;

const isGatewayImage = (url) =>
	url.host === PUBLIC_GATEWAY_URL.toLowerCase() &&
	url.pathname.startsWith('/ipfs/') &&
	url.searchParams.has('img-width');

const keepNewestImages = async (cache) => {
	const keys = await cache.keys();
	await Promise.all(
		keys.slice(0, Math.max(0, keys.length - MAX_CACHED_IMAGES)).map((key) => cache.delete(key))
	);
};

// Cache first. Always fetched as a CORS request so the stored response is never opaque (Chrome
// counts an opaque response as several MB against the storage quota, whatever its real size).
async function respondWithImage(event, url) {
	const cache = await caches.open(IMAGE_CACHE);
	const stored = await cache.match(url.href, { ignoreVary: true });
	if (stored) return stored;

	let response;
	try {
		response = await fetch(new Request(url.href, { mode: 'cors', credentials: 'omit' }));
	} catch {
		// Offline, or the gateway doesn't allow CORS: pass the page's own request through, uncached
		return fetch(event.request);
	}

	if (response.status === 200 && response.type === 'cors') {
		event.waitUntil(
			cache
				.put(url.href, response.clone())
				.then(() => keepNewestImages(cache))
				.catch(() => {})
		);
	}
	return response;
}

const ASSETS = [
	...build, // the app itself
	...files // everything in `static`
];

self.addEventListener('install', (event) => {
	// Create a new cache and add all files to it
	async function addFilesToCache() {
		const cache = await caches.open(CACHE);
		await cache.addAll(ASSETS);
	}

	console.log('installing service worker for version', version);
	console.log('caching assets', ASSETS);
	console.log('caching build', build);

	event.waitUntil(addFilesToCache());
});

self.addEventListener('activate', (event) => {
	// Remove previous cached data from disk
	async function deleteOldCaches() {
		for (const key of await caches.keys()) {
			if (key !== CACHE && key !== IMAGE_CACHE) await caches.delete(key);
		}
	}

	event.waitUntil(deleteOldCaches());
});

self.addEventListener('fetch', (event) => {
	// ignore POST requests etc
	if (event.request.method !== 'GET') return;

	const url = new URL(event.request.url);

	if (isGatewayImage(url)) {
		event.respondWith(respondWithImage(event, url));
		return;
	}

	async function respond() {
		const cache = await caches.open(CACHE);

		// `build`/`files` can always be served from the cache
		if (ASSETS.includes(url.pathname)) {
			const response = await cache.match(url.pathname);

			if (response) {
				return response;
			}
		}

		// for everything else, try the network first, but
		// fall back to the cache if we're offline
		try {
			const response = await fetch(event.request);

			// if we're offline, fetch can return a value that is not a Response
			// instead of throwing - and we can't pass this non-Response to respondWith
			if (!(response instanceof Response)) {
				throw new Error('invalid response from fetch');
			}

			if (response.status === 200) {
				cache.put(event.request, response.clone());
			}

			return response;
		} catch (err) {
			const response = await cache.match(event.request);

			if (response) {
				console.log(`Returning from Cache`, event.request.url);
				return response;
			}

			// if there's no cache, then just error out
			// as there is nothing we can do to respond to this request
			throw err;
		}
	}

	event.respondWith(respond());
});
