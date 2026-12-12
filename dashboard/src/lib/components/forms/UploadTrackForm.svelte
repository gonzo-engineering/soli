<script lang="ts">
	import { API_BASE } from '$lib/config';
	import { supabase } from '$lib/supabase';
	import { parseBlob } from 'music-metadata';
	import { explainNotMp3, sniffMp3Blob } from '@soli/shared/audio';
	import { TRACK_UPLOAD_MAX_BYTES, TRACK_UPLOAD_MIME_TYPE } from '@soli/shared/config';
	import { normaliseIsrc } from '@soli/shared/utils';

	const {
		artistId,
		onTracksUploaded
	}: {
		artistId: string;
		onTracksUploaded: (count: number, allDone: boolean) => void;
	} = $props();

	type UploadItem = {
		id: string;
		file: File;
		title: string;
		// Optional. Prefilled from the file's tags when it has one.
		isrc: string;
		durationSeconds: number;
		status: 'pending' | 'uploading' | 'done' | 'error';
		error?: string;
	};

	const CONCURRENCY = 3;
	const MAX_MB = Math.round(TRACK_UPLOAD_MAX_BYTES / 1024 / 1024);

	let items = $state<UploadItem[]>([]);
	let error = $state<string | null>(null);
	let rejected = $state<string[]>([]);
	let isDragging = $state(false);
	let isUploading = $state(false);

	// An ISRC is optional, but if one is entered it has to be valid and not used twice here.
	// (The API also rejects an ISRC that is already on a track in the catalogue.)
	const isrcProblem = (item: UploadItem) => {
		if (item.isrc.trim() === '') return null;
		const isrc = normaliseIsrc(item.isrc);
		if (!isrc) return 'Not a valid ISRC. It should look like GB-ABC-24-00123.';
		const sameIsrcCount = items.filter(
			(other) => other.status !== 'done' && normaliseIsrc(other.isrc) === isrc
		).length;
		return sameIsrcCount > 1 ? 'Another track in this list has the same ISRC.' : null;
	};

	const queueable = $derived(items.filter((i) => i.status === 'pending' || i.status === 'error'));

	// Why a file can't be uploaded, or null if it can. Looks at the file's bytes, not its name or
	// the browser's reported type: a renamed WAV reports itself as audio/mpeg.
	const problemWith = async (file: File): Promise<string | null> => {
		if (!(await sniffMp3Blob(file))) return await explainNotMp3(file);
		if (file.size > TRACK_UPLOAD_MAX_BYTES) {
			return `is ${Math.round(file.size / 1024 / 1024)} MB, over the ${MAX_MB} MB limit.`;
		}
		return null;
	};

	const addFiles = async (files: FileList | File[] | null | undefined) => {
		if (!files) return;
		error = null;
		const rejections: string[] = [];

		for (const file of Array.from(files)) {
			const problem = await problemWith(file);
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

			items.push({
				id: crypto.randomUUID(),
				file,
				title: file.name.replace(/\.[^/.]+$/, ''),
				isrc,
				durationSeconds,
				status: 'pending'
			});
		}

		rejected = rejections;
	};

	const removeItem = (id: string) => {
		items = items.filter((i) => i.id !== id);
	};

	const uploadItem = async (item: UploadItem) => {
		item.status = 'uploading';
		item.error = undefined;
		let trackId: string | undefined;

		try {
			const prepareResponse = await fetch(`${API_BASE}/tracks/upload-url`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					artistId,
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
				.from('tracks')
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
	};

	const runQueue = async (queue: UploadItem[]) => {
		let next = 0;
		const worker = async () => {
			while (next < queue.length) {
				const item = queue[next++];
				await uploadItem(item);
			}
		};
		await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker));
	};

	const handleSubmit = async (e: SubmitEvent) => {
		e.preventDefault();
		error = null;

		if (queueable.some((i) => !i.title.trim())) {
			error = 'Every track needs a title';
			return;
		}
		if (queueable.some((i) => isrcProblem(i))) {
			error = 'Fix the ISRC on the tracks marked below, or clear it.';
			return;
		}

		const queue = [...queueable];
		if (queue.length === 0) return;

		isUploading = true;
		await runQueue(queue);
		isUploading = false;

		const succeeded = queue.filter((i) => i.status === 'done').length;

		// Keep only failures in the list so they can be retried
		items = items.filter((i) => i.status !== 'done');

		if (succeeded > 0) {
			onTracksUploaded(succeeded, items.length === 0);
		}
	};

	const handleDragOver = (e: DragEvent) => {
		e.preventDefault();
		isDragging = true;
	};

	const handleDragLeave = () => {
		isDragging = false;
	};

	const handleDrop = (e: DragEvent) => {
		e.preventDefault();
		isDragging = false;
		addFiles(e.dataTransfer?.files);
	};

	const statusLabel = (item: UploadItem) => {
		switch (item.status) {
			case 'uploading':
				return 'Uploading...';
			case 'done':
				return 'Done';
			case 'error':
				return item.error ?? 'Failed';
			default:
				return 'Ready';
		}
	};
</script>

<h3>Upload Tracks</h3>

{#if error}
	<p class="error">{error}</p>
{/if}

{#if rejected.length > 0}
	<ul class="error rejected" aria-label="Files that were not added">
		{#each rejected as message (message)}
			<li>{message}</li>
		{/each}
	</ul>
{/if}

<form onsubmit={handleSubmit}>
	<div
		class="drop-zone"
		class:dragging={isDragging}
		ondragover={handleDragOver}
		ondragleave={handleDragLeave}
		ondrop={handleDrop}
		role="region"
		aria-label="MP3 file drop zone"
	>
		<div>Drag and drop MP3 files here</div>
		<div>or</div>
		<label class="file-input-label">
			Browse
			<input
				type="file"
				accept="audio/mpeg,.mp3"
				multiple
				disabled={isUploading}
				onchange={(e) => {
					addFiles(e.currentTarget.files);
					// Allow re-selecting the same files after removing them
					e.currentTarget.value = '';
				}}
			/>
		</label>
		<small class="hint">MP3 only, up to {MAX_MB} MB per track.</small>
	</div>

	{#if items.length > 0}
		<ul class="items">
			{#each items as item (item.id)}
				<li class="item" class:failed={item.status === 'error'} class:done={item.status === 'done'}>
					<div class="item-file">{item.file.name}</div>
					<div class="item-row">
						<input
							type="text"
							aria-label={`Title for ${item.file.name}`}
							bind:value={item.title}
							disabled={isUploading || item.status === 'done'}
						/>
						<button
							type="button"
							onclick={() => removeItem(item.id)}
							disabled={item.status === 'uploading'}
						>
							Remove
						</button>
					</div>
					<input
						type="text"
						class="isrc"
						aria-label={`ISRC for ${item.file.name} (optional)`}
						placeholder="ISRC (optional), e.g. GB-ABC-24-00123"
						maxlength="20"
						autocomplete="off"
						spellcheck="false"
						bind:value={item.isrc}
						disabled={isUploading || item.status === 'done'}
					/>
					{#if isrcProblem(item)}
						<small class="status problem">{isrcProblem(item)}</small>
					{/if}
					<small class="status">{statusLabel(item)}</small>
				</li>
			{/each}
		</ul>
	{/if}

	<button type="submit" disabled={isUploading || queueable.length === 0}>
		{#if isUploading}
			Uploading...
		{:else if queueable.length === 0}
			Upload
		{:else}
			Upload {queueable.length} track{queueable.length > 1 ? 's' : ''}
		{/if}
	</button>
</form>

<style>
	.drop-zone {
		border: 2px dashed var(--color-accent, #888);
		border-radius: 8px;
		padding: 2rem;
		text-align: center;
		transition:
			border-color 0.2s ease,
			background-color 0.2s ease;
		cursor: default;
	}
	.drop-zone.dragging {
		border-color: var(--color-text, white);
		background-color: rgba(255, 255, 255, 0.05);
	}
	.file-input-label {
		display: inline-block;
		cursor: pointer;
		padding: 0.4rem 1rem;
		border: 1px solid var(--color-accent, #888);
		border-radius: 4px;
	}
	.file-input-label input {
		display: none;
	}
	.items {
		list-style: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}
	.item {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		padding: 0.75rem;
		border: 1px solid var(--color-border, #444);
		border-radius: 6px;
	}
	.item.failed {
		border-color: rgb(255, 162, 162);
	}
	.item.done {
		opacity: 0.6;
	}
	.item-file {
		font-size: 0.8rem;
		opacity: 0.7;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.item-row {
		display: flex;
		gap: 0.5rem;
		align-items: center;
	}
	.status {
		font-size: 0.75rem;
	}
	.isrc {
		font-family: monospace;
	}
	.status.problem {
		color: rgb(255, 162, 162);
	}
	.item.failed .status {
		color: rgb(255, 162, 162);
	}
	.error {
		color: rgb(255, 162, 162);
	}
	.rejected {
		list-style: none;
		padding: 0;
		margin: 0.5rem 0;
	}
	.hint {
		display: block;
		margin-top: 0.75rem;
		opacity: 0.7;
	}
</style>
