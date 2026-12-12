import { env } from '$env/dynamic/private';
import { unwrapTrackKey, wrapTrackKey } from './track-key-crypto';

// Read at call time (not build time) so a missing variable only breaks key routes.
const masterKey = () => {
	const key = env.TRACK_KEY_MASTER_KEY ? Buffer.from(env.TRACK_KEY_MASTER_KEY, 'base64') : null;
	if (!key || key.length !== 32) {
		throw new Error('TRACK_KEY_MASTER_KEY must be set to 32 random bytes, base64-encoded');
	}
	return key;
};

export const wrapKey = (trackId: string, keyHex: string) =>
	wrapTrackKey(masterKey(), trackId, keyHex);
export const unwrapKey = (trackId: string, wrapped: string) =>
	unwrapTrackKey(masterKey(), trackId, wrapped);
