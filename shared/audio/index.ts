// Content checks for uploaded audio. Framework-agnostic: used by the dashboard form (reading a
// File) and by the API (reading byte ranges from storage). The extension and the browser's
// reported MIME type are easy to get wrong (a renamed .wav reports as audio/mpeg), so these
// look at the bytes themselves.

import { id3v2Size, parseMp3Frame, type Mp3Frame } from './mp3-frame';

/** Reads bytes [start, end) of a file. May return fewer bytes near the end of the file. */
export type ReadRange = (start: number, end: number) => Promise<Uint8Array>;

export type AudioKind = 'mp3' | 'wav' | 'flac' | 'ogg' | 'm4a' | 'aiff' | 'unknown';

// Real MP3 data is a chain of frames, so require several in a row rather than one lucky match.
const FRAMES_REQUIRED = 3;
const SCAN_BYTES = 16 * 1024;

const hasFrameChain = (b: Uint8Array): boolean => {
	for (let start = 0; start < b.length - 4 && start < 4096; start++) {
		const first = parseMp3Frame(b, start);
		if (!first) continue;
		let position = start;
		let frames = 0;
		let frame: Mp3Frame | null = first;
		while (
			frame &&
			frame.version === first.version &&
			frame.sampleRate === first.sampleRate &&
			frames < FRAMES_REQUIRED
		) {
			frames++;
			position += frame.length;
			frame = parseMp3Frame(b, position);
		}
		if (frames >= FRAMES_REQUIRED) return true;
	}
	return false;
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

export * from './hls-encrypt';
