export const APP_DOMAIN = 'https://soli.network';
export const APP_LOCAL_PORT = 3000;

export const DASHBOARD_DOMAIN = 'https://dashboard.soli.network';
export const DASHBOARD_LOCAL_PORT = 3001;

export const API_DOMAIN = 'https://api.soli.network';
export const API_LOCAL_PORT = 3002;

// Soli keeps the platform fee on each top-up in its Stripe balance. The fee on a top-up is only
// accounted for this many days after the top-up, long enough for a refund to show up first.
export const TOPUP_FEE_HOLD_DAYS = 7;

// An artist is paid once their unpaid earnings reach this much (in pence). Below it they carry over
// to the next weekly run, so small amounts don't each cost a payout fee.
export const MIN_PAYOUT_PENCE = 1000;

// Where an artist's Stripe account can be. Soli is a UK platform, and Stripe documents cross-border
// transfers between the UK, the EEA, the US, Canada and Switzerland (free between the UK and the
// EEA). Only the UK and the EEA are listed, so an artist outside them gets a clear answer.
export const PAYOUT_COUNTRIES = [
	{ code: 'GB', name: 'United Kingdom' },
	{ code: 'AT', name: 'Austria' },
	{ code: 'BE', name: 'Belgium' },
	{ code: 'BG', name: 'Bulgaria' },
	{ code: 'HR', name: 'Croatia' },
	{ code: 'CY', name: 'Cyprus' },
	{ code: 'CZ', name: 'Czechia' },
	{ code: 'DK', name: 'Denmark' },
	{ code: 'EE', name: 'Estonia' },
	{ code: 'FI', name: 'Finland' },
	{ code: 'FR', name: 'France' },
	{ code: 'DE', name: 'Germany' },
	{ code: 'GR', name: 'Greece' },
	{ code: 'HU', name: 'Hungary' },
	{ code: 'IS', name: 'Iceland' },
	{ code: 'IE', name: 'Ireland' },
	{ code: 'IT', name: 'Italy' },
	{ code: 'LV', name: 'Latvia' },
	{ code: 'LI', name: 'Liechtenstein' },
	{ code: 'LT', name: 'Lithuania' },
	{ code: 'LU', name: 'Luxembourg' },
	{ code: 'MT', name: 'Malta' },
	{ code: 'NL', name: 'Netherlands' },
	{ code: 'NO', name: 'Norway' },
	{ code: 'PL', name: 'Poland' },
	{ code: 'PT', name: 'Portugal' },
	{ code: 'RO', name: 'Romania' },
	{ code: 'SK', name: 'Slovakia' },
	{ code: 'SI', name: 'Slovenia' },
	{ code: 'ES', name: 'Spain' },
	{ code: 'SE', name: 'Sweden' }
] as const;

export const DEFAULT_PAYOUT_COUNTRY = 'GB';

// The countries artists can actually choose today. The UK, plus the Netherlands as a trial while
// Stripe confirms that Soli's connected accounts can be paid abroad: add codes from PAYOUT_COUNTRIES
// here to open more up. The dashboard only shows a country picker once there is more than one.
export const ENABLED_PAYOUT_COUNTRY_CODES: readonly string[] = ['GB', 'NL'];

export const STRIPE_API_VERSION = '2026-05-27.dahlia';

export const PLATFORM_FEE_PERCENTAGE = 0.1;

// What a listener may add in one top-up, in tokens
export const TOP_UP_MIN_TOKENS = 30;
export const TOP_UP_MAX_TOKENS = 1000;
export const STREAM_THRESHOLD_SECONDS = 30;

// What a listener may set as the price of one stream, in tokens
export const PAY_PER_STREAM_MIN = 1;
export const PAY_PER_STREAM_MAX = 5;

// Tracks are uploaded as MP3 only: streaming doesn't need more, and large lossless files are
// slow to upload, slow to stream and often fail.
export const TRACK_UPLOAD_MIME_TYPE = 'audio/mpeg';
export const TRACK_UPLOAD_MAX_BYTES = 50 * 1024 * 1024;

// Images (release artwork, artist and label profile images) travel through two serverless
// functions on the way to storage, and Netlify rejects request bodies over 6 MB (less once a
// binary body has been base64 encoded), so this has to stay comfortably under that.
export const IMAGE_UPLOAD_MAX_BYTES = 4 * 1024 * 1024;

export const TABLES = {
	users: 'users',
	artists: 'artists',
	artistsRich: 'artists_rich',
	artistMembers: 'artist_members',
	tracks: 'tracks',
	trackKeys: 'track_keys',
	playSessions: 'play_sessions',
	tracksRich: 'tracks_hydrated',
	releaseTracks: 'release_tracks',
	releases: 'releases',
	releasesRich: 'releases_rich',
	streams: 'streams',
	earningsLedger: 'earnings_ledger',
	payouts: 'payouts',
	tokenTopups: 'token_topups',
	betaUsers: 'beta-users',
	likedTracks: 'liked_tracks',
	likedReleases: 'liked_releases',
	followedArtists: 'followed_artists',
	collections: 'collections',
	collectionReleases: 'collection_releases',
	collectionsRich: 'collections_rich',
	mixtapes: 'mixtapes',
	mixtapesRich: 'mixtapes_rich',
	mixtapeTracks: 'mixtape_tracks',
	labels: 'labels',
	labelsRich: 'labels_rich',
	labelMembers: 'label_members'
};

export const cookieOptions = {
	name: `sb-soli.network-auth-token`,
	domain: 'soli.network',
	path: '/',
	maxAge: 60 * 60 * 24 * 365, // 1 year
	sameSite: 'lax' as const
};
