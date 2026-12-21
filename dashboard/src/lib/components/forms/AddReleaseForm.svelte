<script lang="ts">
	import { addRelease, addTracksToRelease } from '$lib/remote-functions/music.remote';
	import { TrackUploadQueue } from '$lib/track-upload-queue.svelte';
	import { genres } from '$lib/utils';
	import type { Track } from '@soli/shared/types';
	import { imageSizeProblem } from '@soli/shared/utils';
	import TrackQueueEditor from './TrackQueueEditor.svelte';

	const {
		artistId,
		availableTracks,
		onTracksUploaded,
		onReleaseAdded
	}: {
		artistId: string;
		// Tracks the artist has already uploaded
		availableTracks: Track[];
		// Called as soon as new tracks have uploaded, even if the release then isn't created,
		// because those tracks now exist in the artist's library
		onTracksUploaded: () => void;
		// `failedTrackCount` is how many tracks could not be added to the new release
		onReleaseAdded: (result: { trackCount: number; failedTrackCount: number }) => void;
	} = $props();

	const queue = new TrackUploadQueue(() => artistId);

	type Stage = 'idle' | 'uploading' | 'creating' | 'adding';
	let stage = $state<Stage>('idle');
	let error = $state<string | null>(null);

	const busy = $derived(stage !== 'idle');
	const artworkProblem = $derived(imageSizeProblem(addRelease.fields.releaseArtwork.value()));

	const buttonLabel = $derived(
		{
			idle: 'Add Release',
			uploading: 'Uploading tracks...',
			creating: 'Creating release...',
			adding: 'Adding tracks...'
		}[stage]
	);

	// The release details are checked before anything is uploaded, so a missing title or
	// artwork doesn't only show up after a long wait for the tracks.
	const missingDetails = (form: HTMLFormElement) => {
		const data = new FormData(form);
		const artwork = data.get('releaseArtwork');
		if (!String(data.get('releaseName') ?? '').trim()) return 'The release needs a title.';
		if (!(artwork instanceof File) || artwork.size === 0) return 'The release needs artwork.';
		const artworkSize = imageSizeProblem(artwork);
		if (artworkSize) return artworkSize;
		if (!data.get('releaseDate')) return 'The release needs a release date.';
		return null;
	};

	const handleSubmit = async (form: HTMLFormElement, submit: () => Promise<boolean>) => {
		error = null;

		const problem = missingDetails(form) ?? queue.validate();
		if (problem) {
			error = problem;
			return;
		}

		try {
			// 1. Upload any new tracks. Tracks that already uploaded are skipped if this is a retry.
			stage = 'uploading';
			const { succeeded, failed } = await queue.uploadAll();
			if (succeeded > 0) onTracksUploaded();
			if (failed > 0) {
				error =
					'Some tracks failed to upload. Fix or remove them and try again. Your release has not been created yet.';
				return;
			}

			// 2. Create the release itself
			stage = 'creating';
			if (!(await submit())) {
				error = 'The release could not be created. Please check the details and try again.';
				return;
			}
			const releaseId = addRelease.result?.releaseId;
			if (!releaseId) {
				error = 'The release could not be created. Please check the details and try again.';
				return;
			}

			// 3. Put the tracks on it, in the order they were listed
			const trackIds = queue.trackIds();
			let failedTrackCount = 0;
			if (trackIds.length > 0) {
				stage = 'adding';
				try {
					const result = await addTracksToRelease({ releaseId, trackIds });
					failedTrackCount = result.failedTrackIds.length;
				} catch (err) {
					console.error(err);
					failedTrackCount = trackIds.length;
				}
			}

			onReleaseAdded({ trackCount: trackIds.length - failedTrackCount, failedTrackCount });
		} catch (err) {
			console.error(err);
			error = 'Something went wrong. Please try again.';
		} finally {
			stage = 'idle';
		}
	};
</script>

<h3>Add Release</h3>

{#if error}
	<p class="error">{error}</p>
{/if}

<form
	id="add-release-form"
	{...addRelease.enhance(async ({ element, submit }) => {
		await handleSubmit(element, submit);
	})}
	enctype="multipart/form-data"
>
	<input {...addRelease.fields.artistId.as('hidden', artistId)} />
	<!--
		`inert` rather than `disabled` while busy: disabled fields are left out of the form's data,
		and the form is submitted part-way through, after the tracks have uploaded.
	-->
	<div class="details" class:busy inert={busy}>
		<label>
			Title
			<input {...addRelease.fields.releaseName.as('text')} />
		</label>
		<label>
			Artwork image file
			<input {...addRelease.fields.releaseArtwork.as('file')} />
		</label>
		{#if artworkProblem}
			<p class="error">{artworkProblem}</p>
		{/if}
		<label>
			Type
			<select {...addRelease.fields.releaseType.as('select')}>
				<option value="album">Album</option>
				<option value="ep">EP</option>
				<option value="single">Single</option>
			</select>
		</label>
		<label>
			Genres
			<select {...addRelease.fields.releaseGenres.as('select multiple')} multiple>
				{#each genres as genre}
					<option value={genre}>{genre}</option>
				{/each}
			</select>
		</label>
		<label>
			Release date
			<input {...addRelease.fields.releaseDate.as('date')} />
		</label>
	</div>
</form>

<!-- Outside the form element, so pressing Enter in a track title can't submit the release -->
<section class="tracks">
	<h4>Tracks (optional)</h4>
	<p class="hint">
		Upload the tracks for this release now, or add some you've already uploaded. You can also add
		tracks later by editing the release.
	</p>
	<TrackQueueEditor {queue} library={availableTracks} numbered disabled={busy} />
</section>

<button type="submit" form="add-release-form" class="default-button" disabled={busy}>{buttonLabel}</button>

<style>
	.details.busy {
		opacity: 0.6;
	}
	.tracks {
		margin: 1.5rem 0;
	}
	.hint {
		opacity: 0.7;
		font-size: 0.85rem;
	}
	.error {
		color: rgb(255, 162, 162);
	}
</style>
