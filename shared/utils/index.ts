import { IMAGE_UPLOAD_MAX_BYTES, PLATFORM_FEE_PERCENTAGE } from '../config';
import type { ReleaseHydrated } from '../types/hydrated';

// Artwork is only ever requested at these widths, so one cached image can serve every place that
// shows it: 200 for lists and small previews, 500 for detail pages, the player and edit forms,
// 1000 for large hero images.
export const IMAGE_WIDTHS = [200, 500, 1000] as const;
export type ImageWidth = (typeof IMAGE_WIDTHS)[number];

/** `gateway` is the gateway host without a scheme (PUBLIC_GATEWAY_URL in each app). */
export const makeImageLink = (gateway: string, cid: string, width: ImageWidth) => {
	return `https://${gateway}/ipfs/${cid}?img-width=${width}`;
};

export const formatReleaseType = (type: string) => {
	switch (type) {
		case 'single':
			return 'Single';
		case 'album':
			return 'Album';
		case 'ep':
			return 'EP';
		default:
			return type;
	}
};

export const sortReleasesByDate = (releases: ReleaseHydrated[]) => {
	return releases.sort((a, b) => {
		return new Date(b.release_date).getTime() - new Date(a.release_date).getTime();
	});
};

export const prettifyDuration = (durationInSeconds: number) => {
	const minutes = Math.floor(durationInSeconds / 60);
	const seconds = durationInSeconds % 60;
	return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
};

// ISRC: 2-letter country code, 3-character registrant, 2-digit year, 5-digit designation.
// Written with or without hyphens (GB-ABC-24-00123); stored without, in capitals.
const ISRC_PATTERN = /^[A-Z]{2}[A-Z0-9]{3}[0-9]{7}$/;

/** The ISRC in its stored form (GBABC2400123), or null if the input isn't a valid ISRC. */
export const normaliseIsrc = (input: string): string | null => {
	const cleaned = input
		.replace(/^\s*isrc[:\s]*/i, '')
		.replace(/[\s-]/g, '')
		.toUpperCase();
	return ISRC_PATTERN.test(cleaned) ? cleaned : null;
};

/** Display form of a stored ISRC: GBABC2400123 -> GB-ABC-24-00123 */
export const formatIsrc = (isrc: string) =>
	`${isrc.slice(0, 2)}-${isrc.slice(2, 5)}-${isrc.slice(5, 7)}-${isrc.slice(7)}`;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whether `value` is a string in UUID format (any version, either case) */
export const isUuid = (value: unknown): value is string =>
	typeof value === 'string' && UUID_PATTERN.test(value);

/** A message if `file` is over the image upload limit, otherwise null */
export const imageSizeProblem = (file: { size: number } | null | undefined) => {
	if (!file || file.size <= IMAGE_UPLOAD_MAX_BYTES) return null;
	const sizeMb = (file.size / 1024 / 1024).toFixed(1);
	const limitMb = Math.round(IMAGE_UPLOAD_MAX_BYTES / 1024 / 1024);
	return `Image is ${sizeMb} MB, over the ${limitMb} MB limit.`;
};

/**
 * The tokens a payment in pence buys. The top-up form charges the tokens plus Soli's cut on top,
 * so this undoes that: 55p buys 50 tokens, 110p buys 100. It is exact for every amount the form
 * allows.
 */
export const tokensForPayment = (pence: number) =>
	Math.round(pence / (1 + PLATFORM_FEE_PERCENTAGE));
