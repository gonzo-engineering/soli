// Browser + Node: split an mp3 at frame boundaries (no re-encode), encrypt each segment
// with AES-128-CBC (random IV per segment) and build an HLS playlist.
// Uses only WebCrypto, so the plaintext never needs to leave the machine running this.

const BITRATES = {
	1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
	2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
};
const SAMPLE_RATES = {
	3: [44100, 48000, 32000],
	2: [22050, 24000, 16000],
	0: [11025, 12000, 8000]
};

// Parse one Layer III frame header at offset i. Returns null if it isn't a valid frame.
function parseFrame(b, i) {
	if (i + 4 > b.length || b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) return null;
	const version = (b[i + 1] >> 3) & 3; // 3 = MPEG1, 2 = MPEG2, 0 = MPEG2.5
	const layer = (b[i + 1] >> 1) & 3; // 1 = Layer III
	if (version === 1 || layer !== 1) return null;
	const bitrateIdx = (b[i + 2] >> 4) & 15;
	const srIdx = (b[i + 2] >> 2) & 3;
	if (bitrateIdx === 0 || bitrateIdx === 15 || srIdx === 3) return null;
	const mpeg1 = version === 3;
	const bitrate = BITRATES[mpeg1 ? 1 : 2][bitrateIdx] * 1000;
	const sampleRate = SAMPLE_RATES[version][srIdx];
	const padding = (b[i + 2] >> 1) & 1;
	const samples = mpeg1 ? 1152 : 576;
	const length = Math.floor(((samples / 8) * bitrate) / sampleRate) + padding;
	return { length, samples, sampleRate };
}

function skipId3v2(b) {
	if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) {
		return 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]);
	}
	return 0;
}

/** Split into whole-frame segments of at least `targetSeconds`. */
export function splitMp3(bytes, targetSeconds = 6) {
	const segments = [];
	let i = skipId3v2(bytes);
	let start = -1;
	let seconds = 0;
	let frames = 0;
	while (i < bytes.length) {
		const f = parseFrame(bytes, i);
		if (!f || i + f.length > bytes.length) {
			i++; // junk, or trailing ID3v1 tag: resync
			continue;
		}
		if (start < 0) start = i;
		seconds += f.samples / f.sampleRate;
		frames++;
		i += f.length;
		if (seconds >= targetSeconds) {
			segments.push({ bytes: bytes.subarray(start, i), duration: seconds });
			start = -1;
			seconds = 0;
			frames = 0;
		}
	}
	if (start >= 0 && frames > 0) {
		segments.push({ bytes: bytes.subarray(start, i), duration: seconds });
	}
	if (segments.length === 0) throw new Error('No MP3 frames found (is this an MP3 file?)');
	return segments;
}

const syncsafe = (n) => [(n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f];

// HLS "packed audio" segments carry their start time in an ID3 PRIV tag (90kHz clock).
function timestampTag(startSeconds) {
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
}

const hex = (u8) => Array.from(u8, (x) => x.toString(16).padStart(2, '0')).join('');

/**
 * @param {Uint8Array} mp3
 * @param {{ keyUrl: string, segmentSeconds?: number }} opts
 * @returns {Promise<{ keyHex: string, playlist: string, files: { name: string, bytes: Uint8Array }[] }>}
 */
export async function encryptMp3ToHls(mp3, { keyUrl, segmentSeconds = 6 }) {
	const rawKey = crypto.getRandomValues(new Uint8Array(16));
	const key = await crypto.subtle.importKey('raw', rawKey, 'AES-CBC', false, ['encrypt']);
	const segments = splitMp3(mp3, segmentSeconds);

	const files = [];
	let elapsed = 0;
	const lines = [
		'#EXTM3U',
		'#EXT-X-VERSION:3',
		`#EXT-X-TARGETDURATION:${Math.ceil(Math.max(...segments.map((s) => s.duration)))}`,
		'#EXT-X-MEDIA-SEQUENCE:0',
		'#EXT-X-PLAYLIST-TYPE:VOD'
	];
	for (const [n, seg] of segments.entries()) {
		const tag = timestampTag(elapsed);
		const plain = new Uint8Array(tag.length + seg.bytes.length);
		plain.set(tag);
		plain.set(seg.bytes, tag.length);

		const iv = crypto.getRandomValues(new Uint8Array(16));
		const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv }, key, plain));
		const name = `seg_${String(n).padStart(3, '0')}.mp3`;
		files.push({ name, bytes: cipher });

		lines.push(
			`#EXT-X-KEY:METHOD=AES-128,URI="${keyUrl}",IV=0x${hex(iv)}`,
			`#EXTINF:${seg.duration.toFixed(6)},`,
			name
		);
		elapsed += seg.duration;
	}
	lines.push('#EXT-X-ENDLIST');
	const playlist = lines.join('\n') + '\n';
	files.push({ name: 'index.m3u8', bytes: new TextEncoder().encode(playlist) });
	return { keyHex: hex(rawKey), playlist, files };
}
