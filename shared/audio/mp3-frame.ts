// MPEG audio Layer III (MP3) frame headers and ID3v2 tags. Shared by the content checks
// (index.ts) and the HLS encryptor (hls-encrypt.ts), which both need to walk a file's frames.

const BITRATES = {
	mpeg1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
	mpeg2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
};
const SAMPLE_RATES: Record<number, number[]> = {
	3: [44100, 48000, 32000], // MPEG 1
	2: [22050, 24000, 16000], // MPEG 2
	0: [11025, 12000, 8000] // MPEG 2.5
};

export type Mp3Frame = {
	/** Bytes, header included */
	length: number;
	version: number;
	sampleRate: number;
	/** Audio samples in the frame, so a frame lasts samples / sampleRate seconds */
	samples: number;
};

/** Parses a Layer III frame header at `i`, or returns null if there isn't one. */
export const parseMp3Frame = (b: Uint8Array, i: number): Mp3Frame | null => {
	if (i + 4 > b.length || b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) return null;
	const version = (b[i + 1] >> 3) & 3; // 3 = MPEG 1, 2 = MPEG 2, 0 = MPEG 2.5, 1 = reserved
	const layer = (b[i + 1] >> 1) & 3; // 1 = Layer III
	if (version === 1 || layer !== 1) return null;
	const bitrateIndex = (b[i + 2] >> 4) & 15;
	const sampleRateIndex = (b[i + 2] >> 2) & 3;
	if (bitrateIndex === 0 || bitrateIndex === 15 || sampleRateIndex === 3) return null;
	const mpeg1 = version === 3;
	const bitrate = BITRATES[mpeg1 ? 'mpeg1' : 'mpeg2'][bitrateIndex] * 1000;
	const sampleRate = SAMPLE_RATES[version][sampleRateIndex];
	const padding = (b[i + 2] >> 1) & 1;
	const length = Math.floor(((mpeg1 ? 144 : 72) * bitrate) / sampleRate) + padding;
	return { length, version, sampleRate, samples: mpeg1 ? 1152 : 576 };
};

/** Size of an ID3v2 tag at the start of the file (header included), or 0 if there isn't one. */
export const id3v2Size = (head: Uint8Array): number => {
	if (head.length < 10 || head[0] !== 0x49 || head[1] !== 0x44 || head[2] !== 0x33) return 0;
	const size =
		((head[6] & 0x7f) << 21) |
		((head[7] & 0x7f) << 14) |
		((head[8] & 0x7f) << 7) |
		(head[9] & 0x7f);
	const hasFooter = (head[5] & 0x10) !== 0;
	return 10 + size + (hasFooter ? 10 : 0);
};
