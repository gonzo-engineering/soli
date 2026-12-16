// Lets Netlify's CDN keep a copy of a public, read-only response and serve it without waking the
// function or touching the database. Only successful responses are cached.
//
// - `durable` shares the copy between edge nodes, so a quiet site doesn't keep hitting cold ones.
// - `stale-while-revalidate` serves the old copy at once while a fresh one is fetched.
// - Browsers are told to revalidate, so only the CDN holds a copy and a change is never stuck in
//   someone's browser.
// - hooks.server.ts echoes the caller's Origin in the CORS header, so the copy must vary on it.
export const cachePublicResponse = (
	response: Response,
	{ maxAgeSeconds = 60, staleSeconds = 120 } = {}
) => {
	if (!response.ok) return response;

	response.headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
	response.headers.set(
		'Netlify-CDN-Cache-Control',
		`public, durable, max-age=${maxAgeSeconds}, stale-while-revalidate=${staleSeconds}`
	);
	response.headers.set('Netlify-Vary', 'header=Origin');
	response.headers.append('Vary', 'Origin');
	return response;
};
