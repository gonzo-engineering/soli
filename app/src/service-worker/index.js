import { version } from '$app/env';
import { immutable, assets } from '$app/manifest';
import { asset, resolve } from '$app/paths';
import { self } from '$app/service-worker';

// Create a unique cache name for this deployment
const CACHE = `cache-${version}`;

// Manifest paths are relative to the base path (no leading slash), so turn them into
// absolute pathnames that match `url.pathname` below. Files from `static` are typed as
// asset paths, which `asset` (not `resolve`) accepts.
const BUILD = immutable.map((file) => resolve(file.path)); // the app itself
const FILES = assets.map((file) => asset(file.path)); // everything in `static`

/** @type {string[]} */
const ASSETS = [...BUILD, ...FILES];

self.addEventListener('install', (event) => {
	// Create a new cache and add all files to it
	async function addFilesToCache() {
		const cache = await caches.open(CACHE);
		await cache.addAll(ASSETS);
	}

	console.log('installing service worker for version', version);
	console.log('caching assets', ASSETS);
	console.log('caching build', BUILD);

	event.waitUntil(addFilesToCache());
});

self.addEventListener('activate', (event) => {
	// Remove previous cached data from disk
	async function deleteOldCaches() {
		for (const key of await caches.keys()) {
			if (key !== CACHE) await caches.delete(key);
		}
	}

	event.waitUntil(deleteOldCaches());
});

self.addEventListener('fetch', (event) => {
	// ignore POST requests etc
	if (event.request.method !== 'GET') return;

	async function respond() {
		const url = new URL(event.request.url);
		const cache = await caches.open(CACHE);

		// build output and static files can always be served from the cache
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
