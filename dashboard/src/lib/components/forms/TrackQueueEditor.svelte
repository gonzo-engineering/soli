<script lang="ts">
	import { MAX_MB, type QueueItem, type TrackUploadQueue } from '#lib/track-upload-queue.svelte.js';
	import type { Track } from '@soli/shared/types';
	import MoveButtons from './MoveButtons.svelte';

	const {
		queue,
		library = [],
		numbered = false,
		disabled = false
	}: {
		queue: TrackUploadQueue;
		// Tracks the artist has already uploaded, which can be added to the list
		library?: Track[];
		// Show each track's position and let the artist reorder them
		numbered?: boolean;
		disabled?: boolean;
	} = $props();

	let isDragging = $state(false);

	const locked = $derived(disabled || queue.isUploading);

	const libraryOptions = $derived(
		library.filter((track) => !queue.items.some((i) => i.trackId === track.id))
	);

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
		if (!locked) queue.addFiles(e.dataTransfer?.files);
	};

	const statusLabel = (item: QueueItem) => {
		switch (item.status) {
			case 'uploading':
				return 'Uploading...';
			case 'done':
				return item.source === 'library' ? 'Already uploaded' : 'Uploaded';
			case 'error':
				return item.error ?? 'Failed';
			default:
				return 'Ready';
		}
	};
</script>

{#if queue.error}
	<p class="error">{queue.error}</p>
{/if}

{#if queue.rejected.length > 0}
	<ul class="error rejected" aria-label="Files that were not added">
		{#each queue.rejected as message (message)}
			<li>{message}</li>
		{/each}
	</ul>
{/if}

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
			disabled={locked}
			onchange={(e) => {
				queue.addFiles(e.currentTarget.files);
				// Allow re-selecting the same files after removing them
				e.currentTarget.value = '';
			}}
		/>
	</label>
	<small class="hint">MP3 only, up to {MAX_MB} MB per track.</small>
</div>

{#if library.length > 0}
	<label class="library-picker">
		Or add a track you've already uploaded
		<select
			disabled={locked || libraryOptions.length === 0}
			onchange={(e) => {
				const track = libraryOptions.find((t) => t.id === e.currentTarget.value);
				if (track) queue.addLibraryTrack(track);
				e.currentTarget.value = '';
			}}
		>
			<option value="">
				{libraryOptions.length === 0 ? 'All of your tracks are in the list' : 'Choose a track...'}
			</option>
			{#each libraryOptions as track (track.id)}
				<option value={track.id}>{track.title}</option>
			{/each}
		</select>
	</label>
{/if}

{#if queue.items.length > 0}
	<ul class="items">
		{#each queue.items as item, index (item.id)}
			{@const isNew = item.source === 'upload'}
			{@const settled = item.status === 'done'}
			<li class="item" class:failed={item.status === 'error'} class:done={settled && isNew}>
				{#if isNew}
					<div class="item-file">{item.file?.name}</div>
				{/if}
				<div class="item-row">
					{#if numbered}
						<span class="position" aria-label="Track number">{index + 1}.</span>
					{/if}
					{#if isNew}
						<input
							type="text"
							aria-label={`Title for ${item.file?.name}`}
							bind:value={item.title}
							disabled={locked || settled}
						/>
					{:else}
						<span class="library-title">{item.title}</span>
					{/if}
					{#if numbered}
						<MoveButtons
							label={item.title}
							{index}
							count={queue.items.length}
							disabled={locked}
							onMove={(direction) => queue.move(item.id, direction)}
						/>
					{/if}
					<button
						type="button"
						onclick={() => queue.remove(item.id)}
						disabled={disabled || item.status === 'uploading'}
					>
						Remove
					</button>
				</div>
				{#if isNew}
					<input
						type="text"
						class="isrc"
						aria-label={`ISRC for ${item.file?.name} (optional)`}
						placeholder="ISRC (optional), e.g. GB-ABC-24-00123"
						maxlength="20"
						autocomplete="off"
						spellcheck="false"
						bind:value={item.isrc}
						disabled={locked || settled}
					/>
					{#if queue.isrcProblem(item)}
						<small class="status problem">{queue.isrcProblem(item)}</small>
					{/if}
				{/if}
				<small class="status">{statusLabel(item)}</small>
			</li>
		{/each}
	</ul>
{/if}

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
	.library-picker {
		display: block;
		margin: 0.75rem 0;
	}
	.items {
		list-style: none;
		padding: 0;
		margin: 0.75rem 0;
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
	.library-title {
		flex: 1;
	}
	.position {
		min-width: 1.5rem;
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
