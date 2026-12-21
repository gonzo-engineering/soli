<script lang="ts">
	import { TrackUploadQueue } from '$lib/track-upload-queue.svelte';
	import TrackQueueEditor from './TrackQueueEditor.svelte';

	const {
		artistId,
		onTracksUploaded
	}: {
		artistId: string;
		onTracksUploaded: (count: number, allDone: boolean) => void;
	} = $props();

	const queue = new TrackUploadQueue(() => artistId);

	const handleSubmit = async (e: SubmitEvent) => {
		e.preventDefault();
		queue.error = null;

		const problem = queue.validate();
		if (problem) {
			queue.error = problem;
			return;
		}
		if (queue.queueable.length === 0) return;

		const { succeeded } = await queue.uploadAll();

		// Keep only failures in the list so they can be retried
		queue.clearUploaded();

		if (succeeded > 0) {
			onTracksUploaded(succeeded, queue.items.length === 0);
		}
	};
</script>

<h3>Upload Tracks</h3>

<form onsubmit={handleSubmit}>
	<TrackQueueEditor {queue} />

	<button type="submit" class="default-button" disabled={queue.isUploading || queue.queueable.length === 0}>
		{#if queue.isUploading}
			Uploading...
		{:else if queue.queueable.length === 0}
			Upload
		{:else}
			Upload {queue.queueable.length} track{queue.queueable.length > 1 ? 's' : ''}
		{/if}
	</button>
</form>
