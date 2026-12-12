// Content checks for uploaded audio. Framework-agnostic: used by the dashboard form (reading a
// File) and by the API (reading byte ranges from storage). The extension and the browser's
// reported MIME type are easy to get wrong (a renamed .wav reports as audio/mpeg), so these
// look at the bytes themselves.

/** Reads bytes [start, end) of a file. May return fewer bytes near the end of the file. */
export type ReadRange = (start: number, end: number) => Promise<Uint8Array>;

export type AudioKind = 'mp3' | 'wav' | 'flac' | 'ogg' | 'm4a' | 'aiff' | 'unknown';

const BITRATES = {
	mpeg1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
	mpeg2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
};
const SAMPLE_RATES: Record<number, number[]> = {
	3: [44100, 48000, 32000], // MPEG 1
	2: [22050, 24000, 16000], // MPEG 2
	0: [11025, 12000, 8000] // MPEG 2.5
};

type Frame = { length: number; version: number; sampleRate: number };

// Parses an MPEG audio Layer III frame header at `i`, or returns null if there isn't one.
const parseFrame = (b: Uint8Array, i: number): Frame | null => {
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
	return { length, version, sampleRate };
};

// Real MP3 data is a chain of frames, so require several in a row rather than one lucky match.
const FRAMES_REQUIRED = 3;
const SCAN_BYTES = 16 * 1024;

const hasFrameChain = (b: Uint8Array): boolean => {
	for (let start = 0; start < b.length - 4 && start < 4096; start++) {
		const first = parseFrame(b, start);
		if (!first) continue;
		let position = start;
		let frames = 0;
		let frame: Frame | null = first;
		while (
			frame &&
			frame.version === first.version &&
			frame.sampleRate === first.sampleRate &&
			frames < FRAMES_REQUIRED
		) {
			frames++;
			position += frame.length;
			frame = parseFrame(b, position);
		}
		if (frames >= FRAMES_REQUIRED) return true;
	}
	return false;
};

/** Size of an ID3v2 tag at the start of the file (header included), or 0 if there isn't one. */
const id3v2Size = (head: Uint8Array): number => {
	if (head.length < 10 || head[0] !== 0x49 || head[1] !== 0x44 || head[2] !== 0x33) return 0;
	const size =
		((head[6] & 0x7f) << 21) |
		((head[7] & 0x7f) << 14) |
		((head[8] & 0x7f) << 7) |
		(head[9] & 0x7f);
	const hasFooter = (head[5] & 0x10) !== 0;
	return 10 + size + (hasFooter ? 10 : 0);
};

/** True if the file's data is MP3 (MPEG audio Layer III), whatever it is called. */
export const sniffMp3 = async (read: ReadRange): Promise<boolean> => {
	const head = await read(0, 10);
	const tag = id3v2Size(head);
	const body = await read(tag, tag + SCAN_BYTES);
	return hasFrameChain(body);
};

export const sniffMp3Blob = (blob: Blob) =>
	sniffMp3(async (start, end) => new Uint8Array(await blob.slice(start, end).arrayBuffer()));

const ascii = (b: Uint8Array, from: number, to: number) =>
	String.fromCharCode(...b.slice(from, to));

/** Best guess at what a non-MP3 audio file is, so the error message can say so. */
export const detectAudioKind = (head: Uint8Array): AudioKind => {
	if (ascii(head, 0, 4) === 'RIFF' && ascii(head, 8, 12) === 'WAVE') return 'wav';
	if (ascii(head, 0, 4) === 'fLaC') return 'flac';
	if (ascii(head, 0, 4) === 'OggS') return 'ogg';
	if (ascii(head, 4, 8) === 'ftyp') return 'm4a';
	if (ascii(head, 0, 4) === 'FORM' && ascii(head, 8, 12) === 'AIFF') return 'aiff';
	return 'unknown';
};

const KIND_LABELS: Record<Exclude<AudioKind, 'mp3' | 'unknown'>, string> = {
	wav: 'a WAV file',
	flac: 'a FLAC file',
	ogg: 'an Ogg file',
	m4a: 'an M4A/AAC file',
	aiff: 'an AIFF file'
};

/** Why a file that failed `sniffMp3` was rejected, in words an artist can act on. */
export const explainNotMp3 = async (blob: Blob): Promise<string> => {
	const head = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
	const kind = detectAudioKind(head);
	if (kind !== 'mp3' && kind !== 'unknown') {
		return `is ${KIND_LABELS[kind]}. Please convert it to MP3 first.`;
	}
	return 'is not a valid MP3 file.';
};
