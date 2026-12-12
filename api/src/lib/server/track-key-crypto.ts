import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

// Track keys are stored wrapped with AES-256-GCM under a master key that only the API
// holds. A database leak alone can't decrypt any audio. The track id is bound in as
// additional authenticated data, so a wrapped key can't be swapped onto another track.

const IV_BYTES = 12;
const TAG_BYTES = 16;

export const wrapTrackKey = (masterKey: Buffer, trackId: string, keyHex: string): string => {
	const iv = randomBytes(IV_BYTES);
	const cipher = createCipheriv('aes-256-gcm', masterKey, iv);
	cipher.setAAD(Buffer.from(trackId));
	const ciphertext = Buffer.concat([cipher.update(Buffer.from(keyHex, 'hex')), cipher.final()]);
	return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('base64');
};

export const unwrapTrackKey = (masterKey: Buffer, trackId: string, wrapped: string): Buffer => {
	const bytes = Buffer.from(wrapped, 'base64');
	const iv = bytes.subarray(0, IV_BYTES);
	const tag = bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
	const ciphertext = bytes.subarray(IV_BYTES + TAG_BYTES);
	const decipher = createDecipheriv('aes-256-gcm', masterKey, iv);
	decipher.setAAD(Buffer.from(trackId));
	decipher.setAuthTag(tag);
	return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
};
