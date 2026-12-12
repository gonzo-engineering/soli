import { API_BASE } from '#lib/config.js';
import { supabase } from '#lib/supabase.js';
import { parseBlob } from 'music-metadata';
import { explainNotMp3, sniffMp3Blob } from '@soli/shared/audio';
import {
	STORAGE_BUCKETS,
	TRACK_UPLOAD_MAX_BYTES,
	TRACK_UPLOAD_MIME_TYPE
} from '@soli/shared/config';
import type { Track } from '@soli/shared/types';
import { normaliseIsrc } from '@soli/shared/utils';
import { moveItem } from '#lib/utils/index.js';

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

	async #upload(item: QueueItem) {
		if (!item.file) return;
		item.status = 'uploading';
		item.error = undefined;
		let trackId: string | undefined;

		try {
			const prepareResponse = await fetch(`${API_BASE}/tracks/upload-url`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					artistId: this.#getArtistId(),
					title: item.title.trim(),
					durationSeconds: item.durationSeconds,
					fileSize: item.file.size,
					isrc: item.isrc.trim()
				})
			});

			if (!prepareResponse.ok) {
				const data = await prepareResponse.json().catch(() => ({}));
				throw new Error(data.error ?? 'Failed to prepare upload');
			}

			const prepared = await prepareResponse.json();
			trackId = prepared.trackId;

			// Always send as audio/mpeg: browsers report MP3s inconsistently (audio/mp3, or nothing)
			const { error: storageError } = await supabase.storage
				.from(STORAGE_BUCKETS.tracks)
				.uploadToSignedUrl(prepared.fileName, prepared.token, item.file, {
					contentType: TRACK_UPLOAD_MIME_TYPE
				});

			if (storageError) {
				const reason = storageError.message.toLowerCase();
				if (reason.includes('maximum allowed size')) {
					throw new Error(`Track is too large (limit is ${MAX_MB} MB)`);
				}
				throw new Error('File upload failed');
			}

			// The file went straight to storage, so ask the API to check what actually arrived
			const finalizeResponse = await fetch(`${API_BASE}/tracks/${trackId}/finalize`, {
				method: 'POST'
			});
			if (!finalizeResponse.ok) {
				const data = await finalizeResponse.json().catch(() => ({}));
				throw new Error(data.error ?? 'Could not verify the upload');
			}

			item.trackId = trackId;
			item.status = 'done';
		} catch (err) {
			item.status = 'error';
			item.error = err instanceof Error ? err.message : 'Upload failed';
			console.error(err);

			// The API creates the track row before the file arrives, so remove it
			// on failure to avoid orphaned rows (and duplicates when retrying)
			if (trackId) {
				await fetch(`${API_BASE}/tracks/${trackId}`, { method: 'DELETE' }).catch(() => {});
			}
		}
	}
}
