import { API_BASE } from '$lib/config';
import { pinDirectory } from '$lib/pin-directory';
import { getApiAccessToken } from '$lib/remote-functions/login.remote';
import { parseBlob } from 'music-metadata';
import {
	encryptMp3ToHls,
	explainNotMp3,
	HLS_PLAYLIST_NAME,
	keyUriFor,
	sniffMp3Blob
} from '@soli/shared/audio';
import { TRACK_UPLOAD_MAX_BYTES } from '@soli/shared/config';
import type { Track } from '@soli/shared/types';
import { normaliseIsrc } from '@soli/shared/utils';
import { moveItem } from '$lib/utils';

const CONCURRENCY = 3;
export const MAX_MB = Math.round(TRACK_UPLOAD_MAX_BYTES / 1024 / 1024);

export type QueueItem = {
	id: string;
	title: string;
	// Optional. Prefilled from the file's tags when it has one.
	isrc: string;
	status: 'pending' | 'uploading' | 'done' | 'error';
	error?: string;
	// 'upload': a file chosen here, sent to storage by the queue.
	// 'library': a track the artist has already uploaded. It is 'done' from the start.
	source: 'upload' | 'library';
	file?: File;
	durationSeconds: number;
	// Set once the track exists (always for library tracks, after a successful upload otherwise)
	trackId?: string;
};

// An ordered list of tracks that are being uploaded, or picked from the artist's library.
// Used by the standalone upload form, and by the add release form, which needs the order
// (it becomes the track listing) and the ids of the tracks once they exist.
export class TrackUploadQueue {
	items = $state<QueueItem[]>([]);
	error = $state<string | null>(null);
	rejected = $state<string[]>([]);
	isUploading = $state(false);

	// A getter, so the queue always uploads for the artist the form is currently showing
	readonly #getArtistId: () => string;

	constructor(getArtistId: () => string) {
		this.#getArtistId = getArtistId;
	}

	// Files that still need uploading (new, or failed and being retried)
	get queueable() {
		return this.items.filter(
			(i) => i.source === 'upload' && (i.status === 'pending' || i.status === 'error')
		);
	}

	// An ISRC is optional, but if one is entered it has to be valid and not used twice here.
	// (The API also rejects an ISRC that is already on a track in the catalogue.)
	isrcProblem(item: QueueItem) {
		if (item.source !== 'upload' || item.isrc.trim() === '') return null;
		const isrc = normaliseIsrc(item.isrc);
		if (!isrc) return 'Not a valid ISRC. It should look like GB-ABC-24-00123.';
		const sameIsrcCount = this.items.filter(
			(other) =>
				other.source === 'upload' && other.status !== 'done' && normaliseIsrc(other.isrc) === isrc
		).length;
		return sameIsrcCount > 1 ? 'Another track in this list has the same ISRC.' : null;
	}

	// Why a file can't be uploaded, or null if it can. Looks at the file's bytes, not its name or
	// the browser's reported type: a renamed WAV reports itself as audio/mpeg.
	async #problemWith(file: File): Promise<string | null> {
		if (!(await sniffMp3Blob(file))) return await explainNotMp3(file);
		if (file.size > TRACK_UPLOAD_MAX_BYTES) {
			return `is ${Math.round(file.size / 1024 / 1024)} MB, over the ${MAX_MB} MB limit.`;
		}
		return null;
	}

	async addFiles(files: FileList | File[] | null | undefined) {
		if (!files) return;
		this.error = null;
		const rejections: string[] = [];

		for (const file of Array.from(files)) {
			const problem = await this.#problemWith(file);
			if (problem) {
				rejections.push(`${file.name} ${problem}`);
				continue;
			}
			let durationSeconds = 0;
			let isrc = '';
			try {
				const metadata = await parseBlob(file);
				durationSeconds = Math.round(metadata.format.duration ?? 0);
				isrc = metadata.common.isrc?.[0] ?? '';
			} catch {
				console.warn('Could not read audio tags for', file.name);
			}

			this.items.push({
				id: crypto.randomUUID(),
				file,
				title: file.name.replace(/\.[^/.]+$/, ''),
				isrc,
				durationSeconds,
				source: 'upload',
				status: 'pending'
			});
		}

		this.rejected = rejections;
	}

	addLibraryTrack(track: Track) {
		if (this.items.some((i) => i.trackId === track.id)) return;
		this.items.push({
			id: track.id,
			trackId: track.id,
			title: track.title,
			isrc: track.isrc ?? '',
			durationSeconds: track.duration_seconds ?? 0,
			source: 'library',
			status: 'done'
		});
	}

	remove(id: string) {
		this.items = this.items.filter((i) => i.id !== id);
	}

	move(id: string, direction: -1 | 1) {
		this.items = moveItem(
			this.items,
			this.items.findIndex((i) => i.id === id),
			direction
		);
	}

	// A message if the list can't be uploaded as it stands, or null if it can
	validate(): string | null {
		if (this.queueable.some((i) => !i.title.trim())) return 'Every track needs a title';
		if (this.queueable.some((i) => this.isrcProblem(i))) {
			return 'Fix the ISRC on the tracks marked below, or clear it.';
		}
		return null;
	}

	// Ids of the tracks that exist, in list order
	trackIds(): string[] {
		return this.items.flatMap((i) => (i.status === 'done' && i.trackId ? [i.trackId] : []));
	}

	// Drops files that uploaded successfully, keeping failures so they can be retried
	clearUploaded() {
		this.items = this.items.filter((i) => !(i.source === 'upload' && i.status === 'done'));
	}

	async uploadAll(): Promise<{ succeeded: number; failed: number }> {
		this.error = null;
		const queue = [...this.queueable];
		if (queue.length === 0) return { succeeded: 0, failed: 0 };

		this.isUploading = true;
		try {
			let next = 0;
			const worker = async () => {
				while (next < queue.length) {
					await this.#upload(queue[next++]);
				}
			};
			await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker));
		} finally {
			this.isUploading = false;
		}

		const succeeded = queue.filter((i) => i.status === 'done').length;
		return { succeeded, failed: queue.length - succeeded };
	}

	// Sends a JSON request to the API as the signed-in artist. Throws with the API's message.
	async #api<T>(path: string, method: string, body: unknown, fallback: string): Promise<T> {
		const accessToken = await getApiAccessToken();
		if (!accessToken) throw new Error('You are signed out. Sign in again to upload.');

		const response = await fetch(`${API_BASE}${path}`, {
			method,
			headers: {
				'Content-Type': 'application/json',
				Authorization: `Bearer ${accessToken}`
			},
			body: JSON.stringify(body)
		});
		const data = await response.json().catch(() => ({}));
		if (!response.ok) throw new Error(data.error ?? fallback);
		return data as T;
	}

	// The audio is encrypted here, in the browser. Only ciphertext and a playlist are pinned to
	// IPFS; the key goes to the API, which hands it out to listeners who have paid for a play.
	// Soli never holds a playable copy of the file.
	async #upload(item: QueueItem) {
		if (!item.file) return;
		item.status = 'uploading';
		item.error = undefined;
		let trackId: string | undefined;

		try {
			const prepared = await this.#api<{ trackId: string }>(
				'/tracks/prepare',
				'POST',
				{
					artistId: this.#getArtistId(),
					title: item.title.trim(),
					durationSeconds: item.durationSeconds,
					fileSize: item.file.size,
					isrc: item.isrc.trim()
				},
				'Failed to prepare upload'
			);
			trackId = prepared.trackId;

			const mp3 = new Uint8Array(await item.file.arrayBuffer());
			let encrypted;
			try {
				encrypted = await encryptMp3ToHls(mp3, { keyUrl: keyUriFor(trackId) });
			} catch {
				throw new Error('Could not read this MP3. Try re-exporting it.');
			}

			const { url } = await this.#api<{ url: string }>(
				`/tracks/${trackId}/pin-url`,
				'POST',
				{},
				'Failed to prepare the upload'
			);
			const cid = await pinDirectory(
				url,
				trackId,
				encrypted.files.map((file) => ({
					...file,
					type: file.name === HLS_PLAYLIST_NAME ? 'application/vnd.apple.mpegurl' : 'audio/mpeg'
				}))
			);

			// Until this succeeds the track has no key and no location, so it can't be played
			await this.#api(
				`/tracks/${trackId}/key`,
				'PUT',
				{ keyHex: encrypted.keyHex, cid },
				'Could not save the track'
			);

			item.trackId = trackId;
			item.status = 'done';
		} catch (err) {
			item.status = 'error';
			item.error = err instanceof Error ? err.message : 'Upload failed';
			console.error(err);

			// The API creates the track row before the audio is pinned, so remove it
			// on failure to avoid orphaned rows (and duplicates when retrying)
			if (trackId) {
				await fetch(`${API_BASE}/tracks/${trackId}`, { method: 'DELETE' }).catch(() => {});
			}
		}
	}
}
