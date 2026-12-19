// Who is calling, as established by a verified Supabase access token. The id is all the site needs
// to know about someone; everything else lives in the database.
export interface AuthUser {
	id: string;
	email?: string;
}

// The same shape as the JWK type in @supabase/auth-js, so its keys can be handed straight to getClaims
export interface Jwk {
	kty: string;
	key_ops: string[];
	alg?: string;
	kid?: string;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	[key: string]: any;
}
export interface Jwks {
	keys: Jwk[];
}

// The part of a Supabase client's `auth` that verifyAccessToken uses
interface ClaimsVerifier {
	getClaims(
		jwt: string,
		options?: { jwks?: Jwks }
	): Promise<{
		data: { claims: { sub?: string; email?: string; role?: string } } | null;
		error: unknown;
	}>;
}

/**
 * The signed-in user a Supabase access token belongs to, or null if the token is forged, expired
 * or not a user's. Checked against Supabase's public keys when the token was signed with one, and
 * by asking Supabase when it was signed with the legacy secret. `getClaims` throws for some bad
 * tokens (an expired one, say) instead of returning an error, so this catches that.
 */
export const verifyAccessToken = async (
	auth: ClaimsVerifier,
	token: string,
	jwks?: Jwks
): Promise<AuthUser | null> => {
	try {
		const { data, error } = await auth.getClaims(token, { jwks });
		return data && !error ? userFromClaims(data.claims) : null;
	} catch {
		return null;
	}
};

/**
 * The user named by a token's claims. Only call this with claims that have been verified (with
 * `auth.getClaims`). Null unless it is a signed-in user's token: the project's own API keys are
 * tokens too, and carry a different role.
 */
export const userFromClaims = (claims: {
	sub?: string;
	email?: string;
	role?: string;
}): AuthUser | null =>
	claims.sub && claims.role === 'authenticated' ? { id: claims.sub, email: claims.email } : null;

/**
 * Remembers the public keys that tokens are signed with, so checking a token needs no call to
 * Supabase. A Supabase client keeps its own copy, but the hooks make a new client for every
 * request, so each one would fetch the keys afresh. Pass the result to `getClaims` as `jwks`.
 * If the keys can't be fetched it hands back the last ones it had, or nothing, and `getClaims`
 * falls back to fetching them itself.
 */
export const createJwksCache = (
	url: string,
	{
		apikey,
		ttlMs = 10 * 60 * 1000,
		fetch: fetchJwks = globalThis.fetch
	}: { apikey?: string; ttlMs?: number; fetch?: typeof globalThis.fetch } = {}
) => {
	let cached: { jwks: Jwks; fetchedAt: number } | undefined;
	let inFlight: Promise<Jwks | undefined> | undefined;

	const load = async () => {
		try {
			const response = await fetchJwks(url, { headers: apikey ? { apikey } : {} });
			if (!response.ok) return cached?.jwks;
			const jwks = (await response.json()) as Jwks;
			if (!Array.isArray(jwks?.keys) || jwks.keys.length === 0) return cached?.jwks;
			cached = { jwks, fetchedAt: Date.now() };
			return jwks;
		} catch {
			return cached?.jwks;
		}
	};

	return async (): Promise<Jwks | undefined> => {
		if (cached && Date.now() - cached.fetchedAt < ttlMs) return cached.jwks;
		// Requests arriving together share one fetch
		inFlight ??= load().finally(() => (inFlight = undefined));
		return inFlight;
	};
};
