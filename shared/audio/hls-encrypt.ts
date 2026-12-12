import { id3v2Size, parseMp3Frame } from './mp3-frame';

// Encrypts an MP3 into AES-128 HLS, entirely with WebCrypto, so the plaintext never has to leave
// the machine running this (the artist's browser). The MP3 is cut at frame boundaries without
// re-encoding; each segment is encrypted with a random IV; the playlist names the key by URL.
// Only the ciphertext and the playlist are meant to be stored. The key goes to the Soli API.

// Playlists name their key with a placeholder, not a real address, so a track encrypted in
// development plays in production and vice versa. Players swap in their own API's address
// when they fetch the key (see xhrSetup in the app's AudioPlayer).
const KEY_URI_PREFIX = 'soli-key://';
export const keyUriFor = (trackId: string) => `${KEY_URI_PREFIX}${trackId}`;
/** The track id in a placeholder key URI, or null if `uri` isn't one */
export const trackIdFromKeyUri = (uri: string) =>
	uri.startsWith(KEY_URI_PREFIX) ? uri.slice(KEY_URI_PREFIX.length) : null;

export const HLS_PLAYLIST_NAME = 'index.m3u8';
export const HLS_SEGMENT_SECONDS = 6;

export type Mp3Segment = { bytes: Uint8Array; duration: number };

/** Splits an MP3 into runs of whole frames, each at least `targetSeconds` long (bar the last). */
export const splitMp3 = (bytes: Uint8Array, targetSeconds = HLS_SEGMENT_SECONDS): Mp3Segment[] => {
	const segments: Mp3Segment[] = [];
	let i = id3v2Size(bytes);
	let start = -1;
	let seconds = 0;
	let frames = 0;

	while (i < bytes.length) {
		const frame = parseMp3Frame(bytes, i);
		if (!frame || i + frame.length > bytes.length) {
			i++; // junk, or a trailing ID3v1 tag: resync
			continue;
		}
		if (start < 0) start = i;
		seconds += frame.samples / frame.sampleRate;
		frames++;
		i += frame.length;
		if (seconds >= targetSeconds) {
			segments.push({ bytes: bytes.subarray(start, i), duration: seconds });
			start = -1;
			seconds = 0;
			frames = 0;
		}
	}
	if (start >= 0 && frames > 0)
		segments.push({ bytes: bytes.subarray(start, i), duration: seconds });
	if (segments.length === 0) throw new Error('No MP3 frames found (is this an MP3 file?)');
	return segments;
};

const syncsafe = (n: number) => [(n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f];

// HLS packed-audio segments carry their start time in an ID3 PRIV tag (90 kHz clock)
const timestampTag = (startSeconds: number) => {
	const owner = new TextEncoder().encode('com.apple.streaming.transportStreamTimestamp\0');
	const data = new Uint8Array(owner.length + 8);
	data.set(owner);
	new DataView(data.buffer).setBigUint64(owner.length, BigInt(Math.round(startSeconds * 90000)));
	const frame = new Uint8Array(10 + data.length);
	frame.set([0x50, 0x52, 0x49, 0x56, ...syncsafe(data.length), 0, 0]); // 'PRIV'
	frame.set(data, 10);
	const tag = new Uint8Array(10 + frame.length);
	tag.set([0x49, 0x44, 0x33, 4, 0, 0, ...syncsafe(frame.length)]); // 'ID3' v2.4
	tag.set(frame, 10);
	return tag;
};

const toHex = (bytes: Uint8Array) =>
	Array.from(bytes, (x) => x.toString(16).padStart(2, '0')).join('');

export type EncryptedHls = {
	/** The AES-128 key, as 32 hex characters. Send it to the API; never store it with the files. */
	keyHex: string;
	playlist: string;
	/** Every file to pin, including index.m3u8, as a flat directory */
	files: { name: string; bytes: Uint8Array }[];
	durationSeconds: number;
};

/**
 * @param keyUrl What the playlist names as the key's location. Use keyUriFor(trackId), so the
 *   playlist doesn't depend on which environment's API made it.
 */
export const encryptMp3ToHls = async (
	mp3: Uint8Array,
	{ keyUrl, segmentSeconds = HLS_SEGMENT_SECONDS }: { keyUrl: string; segmentSeconds?: number }
): Promise<EncryptedHls> => {
	const rawKey = crypto.getRandomValues(new Uint8Array(16));
	const key = await crypto.subtle.importKey('raw', rawKey, 'AES-CBC', false, ['encrypt']);
	const segments = splitMp3(mp3, segmentSeconds);

	const files: EncryptedHls['files'] = [];
	let elapsed = 0;
	const lines = [
		'#EXTM3U',
		'#EXT-X-VERSION:3',
		`#EXT-X-TARGETDURATION:${Math.ceil(Math.max(...segments.map((s) => s.duration)))}`,
		'#EXT-X-MEDIA-SEQUENCE:0',
		'#EXT-X-PLAYLIST-TYPE:VOD'
	];

	for (const [n, segment] of segments.entries()) {
		const tag = timestampTag(elapsed);
		const plain = new Uint8Array(tag.length + segment.bytes.length);
		plain.set(tag);
		plain.set(segment.bytes, tag.length);

		const iv = crypto.getRandomValues(new Uint8Array(16));
		const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv }, key, plain));
		const name = `seg_${String(n).padStart(3, '0')}.mp3`;
		files.push({ name, bytes: cipher });

		lines.push(
			`#EXT-X-KEY:METHOD=AES-128,URI="${keyUrl}",IV=0x${toHex(iv)}`,
			`#EXTINF:${segment.duration.toFixed(6)},`,
			name
		);
		elapsed += segment.duration;
	}
	lines.push('#EXT-X-ENDLIST');

	const playlist = lines.join('\n') + '\n';
	files.push({ name: HLS_PLAYLIST_NAME, bytes: new TextEncoder().encode(playlist) });
	return { keyHex: toHex(rawKey), playlist, files, durationSeconds: elapsed };
};
