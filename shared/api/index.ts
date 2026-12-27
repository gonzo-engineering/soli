import type {
	Artist,
	ArtistCredit,
	ArtistHydrated,
	CollectionHydrated,
	Label,
	LabelHydrated,
	Listener,
	MixtapeHydrated,
	Release,
	ReleaseHydrated,
	StreamLog,
	StripeConnectStatus,
	Track,
	TrackCredit,
	TrackHydrated
} from '../types';

export class ApiError extends Error {
	constructor(
		public readonly status: number,
		public readonly path: string
	) {
		super(`Soli API request to ${path} failed with status ${status}`);
		this.name = 'ApiError';
	}
}

export interface ApiClientOptions {
	// Origin of the API, e.g. `https://api.soli.network`.
	baseUrl: string;
	// Defaults to the global `fetch`. Pass SvelteKit's `fetch` from a load function.
	fetch?: typeof fetch;
	// Sent with every request (e.g. the `origin` header the API's CORS check expects).
	headers?: Record<string, string>;
	// Called when a request fails. Use it to turn failures into framework errors
	// (e.g. SvelteKit's `error(502)`). If omitted, an `ApiError` is thrown.
	onError?: (error: ApiError) => never;
}

type WriteMethod = 'POST' | 'PATCH' | 'PUT' | 'DELETE';

// Typed client for the Soli API. Framework-agnostic: it knows the routes and
// their response types, and leaves error presentation to the caller.
export function createApiClient({
	baseUrl,
	fetch: customFetch,
	headers = {},
	onError
}: ApiClientOptions) {
	const doFetch: typeof fetch = (...args) => (customFetch ?? globalThis.fetch)(...args);

	function fail(status: number, path: string): never {
		const error = new ApiError(status, path);
		if (onError) onError(error);
		throw error;
	}

	// For endpoints that return the data itself.
	async function get<T>(path: string): Promise<T> {
		const res = await doFetch(`${baseUrl}${path}`, { headers });
		if (!res.ok) fail(res.status, path);
		return res.json();
	}

	// For single-item endpoints. The API answers a missing item with an error body (400, or
	// 500 when a `.single()` query finds no row), so those statuses resolve to `null` for the
	// caller to treat as "not found". Anything else unexpected still fails.
	async function getOrNull<T>(path: string): Promise<T | null> {
		const res = await doFetch(`${baseUrl}${path}`, { headers });
		if (res.ok) return res.json();
		if (res.status === 400 || res.status === 404 || res.status === 500) return null;
		fail(res.status, path);
	}

	// Writes send FormData as-is, or a plain object as JSON.
	async function request(method: WriteMethod, path: string, body?: FormData | object) {
		const isFormData = body instanceof FormData;
		const res = await doFetch(`${baseUrl}${path}`, {
			method,
			headers: body && !isFormData ? { 'Content-Type': 'application/json', ...headers } : headers,
			body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body)
		});
		if (!res.ok) fail(res.status, path);
		return res;
	}

	// A write whose response we don't need.
	async function send(method: WriteMethod, path: string, body?: FormData | object) {
		await request(method, path, body);
	}

	// A write that returns JSON.
	async function sendForJson<T>(method: WriteMethod, path: string, body?: FormData | object) {
		return (await request(method, path, body)).json() as Promise<T>;
	}

	return {
		// Public reads
		releases: () => get<ReleaseHydrated[]>('/releases'),
		release: (slug: string) => getOrNull<ReleaseHydrated>(`/releases/${slug}`),
		artists: () => get<Artist[]>('/artists'),
		artist: (slug: string) => getOrNull<ArtistHydrated>(`/artists/${slug}`),
		labels: () => get<LabelHydrated[]>('/labels'),
		label: (slug: string) => getOrNull<Label>(`/labels/${slug}`),
		mixtape: (id: string) => getOrNull<MixtapeHydrated>(`/mixtapes/${id}`),
		collection: (id: string) => getOrNull<CollectionHydrated>(`/collections/${id}`),

		// Artist management reads
		artistReleases: (artistId: string) => get<ReleaseHydrated[]>(`/artists/${artistId}/releases`),
		artistTracks: (artistId: string) => get<Track[]>(`/artists/${artistId}/tracks`),
		artistStreams: (artistId: string) => get<StreamLog[]>(`/artists/${artistId}/streams`),
		// Needs the artist's own access token
		artistStripeStatus: (artistId: string) =>
			get<StripeConnectStatus>(`/artists/${artistId}/stripe`),
		// The tracks other artists have credited this artist on. Needs the artist's own access token.
		artistCredits: (artistId: string) => get<ArtistCredit[]>(`/artists/${artistId}/credits`),
		// The other artists credited on a track. Needs the access token of the track's own artist.
		trackCredits: (trackId: string) => get<TrackCredit[]>(`/tracks/${trackId}/artists`),

		user: {
			profile: (id: string) => get<Listener>(`/users/${id}`),
			collections: (id: string) => get<CollectionHydrated[]>(`/users/${id}/collections`),
			likes: (id: string) => get<TrackHydrated[]>(`/users/${id}/likes`),
			likedReleases: (id: string) => get<ReleaseHydrated[]>(`/users/${id}/liked-releases`),
			following: (id: string) => get<string[]>(`/users/${id}/following`),
			mixtapes: (id: string) => get<MixtapeHydrated[]>(`/users/${id}/mixtapes`),
			artists: (id: string) => get<ArtistHydrated[]>(`/users/${id}/artists`),
			labels: (id: string) => get<LabelHydrated[]>(`/users/${id}/labels`)
		},

		// Sign-in gate
		isBetaUser: async (email: string) =>
			(await sendForJson<{ allowed: boolean }>('POST', '/beta-users/check', { email })).allowed,

		// Listener writes
		setLikedRelease: (userId: string, releaseId: string, addOrRemove: 'add' | 'remove') =>
			send(addOrRemove === 'remove' ? 'DELETE' : 'POST', `/users/${userId}/liked-releases`, {
				releaseId
			}),

		// Dashboard writes
		createRelease: (body: FormData) => sendForJson<Release>('POST', '/releases', body),
		updateRelease: (id: string, body: FormData) => send('PATCH', `/releases/${id}`, body),
		deleteRelease: (id: string) => send('DELETE', `/releases/${id}`),
		reorderReleaseTracks: (releaseId: string, trackIds: string[]) =>
			send('PUT', `/releases/${releaseId}/tracks`, { trackIds }),
		removeTrackFromRelease: (releaseId: string, trackId: string) =>
			send('DELETE', `/releases/${releaseId}/tracks/${trackId}`),
		addTrackToRelease: (body: { releaseId: string; trackId: string; trackNumber: number }) =>
			send('PATCH', '/tracks', body),
		deleteTrack: (id: string) => send('DELETE', `/tracks/${id}`),
		updateArtist: (id: string, body: FormData) => send('PATCH', `/artists/${id}`, body),
		// Each returns a one-time Stripe page to send the artist to
		startStripeOnboarding: (artistId: string, country?: string) =>
			sendForJson<{ url: string }>('POST', `/artists/${artistId}/stripe/onboarding`, { country }),
		openStripeDashboard: (artistId: string) =>
			sendForJson<{ url: string }>('POST', `/artists/${artistId}/stripe/dashboard`),
		updateLabel: (id: string, body: FormData) => send('PATCH', `/labels/${id}`, body)
	};
}

export type ApiClient = ReturnType<typeof createApiClient>;
