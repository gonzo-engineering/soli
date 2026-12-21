<script lang="ts">
	import {
		editRelease,
		addTrackToRelease,
		removeTrackFromRelease,
		reorderReleaseTracks
	} from '$lib/remote-functions/music.remote';
	import { makeImageLink, moveItem } from '$lib/utils';
	import { imageSizeProblem } from '@soli/shared/utils';
	import type { ReleaseHydrated, Track } from '@soli/shared/types';
	import MoveButtons from './MoveButtons.svelte';

	const {
		release,
		availableTracks,
		onReleaseUpdated,
		onTracksChanged
	}: {
		release: ReleaseHydrated;
		availableTracks: Track[];
		onReleaseUpdated: () => void;
		onTracksChanged: () => void;
	} = $props();

	const editPending = $derived(!!editRelease.pending);
	const artworkProblem = $derived(imageSizeProblem(editRelease.fields.releaseArtwork.value()));
	const addPending = $derived(!!addTrackToRelease.pending);

	let removingTrackId = $state<string | null>(null);

	// Only offer tracks that aren't already on this release
	const unassignedTracks = $derived(
		availableTracks.filter((t) => !release.tracks.some((rt) => rt.id === t.id))
	);

	const nextTrackNumber = $derived(release.tracks.length + 1);

	// The order shown. It follows the release, but changes straight away when a track is moved,
	// without waiting for the save and refresh.
	let orderedTracks = $derived(release.tracks);
	let reordering = $state(false);
	let reorderError = $state<string | null>(null);

	const handleMove = async (index: number, direction: -1 | 1) => {
		const previous = orderedTracks;
		const next = moveItem(previous, index, direction);
		if (next === previous) return;

		orderedTracks = next;
		reorderError = null;
		reordering = true;
		try {
			await reorderReleaseTracks({ releaseId: release.id, trackIds: next.map((t) => t.id) });
			onTracksChanged();
		} catch (err) {
			console.error(err);
			orderedTracks = previous;
			reorderError = "Couldn't save the new track order. Please try again.";
		} finally {
			reordering = false;
		}
	};

	const handleRemove = async (trackId: string) => {
		removingTrackId = trackId;
		try {
			await removeTrackFromRelease({ releaseId: release.id, trackId });
			onTracksChanged();
		} finally {
			removingTrackId = null;
		}
	};
</script>

<h3>Edit release - {release.title}</h3>

<div class="release-forms">
	<div class="release-details-form">
		<form
			{...editRelease.enhance(async ({ submit }) => {
				if (artworkProblem) return;
				if (await submit()) {
					onReleaseUpdated();
				}
			})}
			enctype="multipart/form-data"
			class:pending={editPending}
		>
			<input {...editRelease.fields.releaseId.as('hidden', release.id)} />

			{#if release.artwork_ipfs_cid}
				<img
					src={makeImageLink(release.artwork_ipfs_cid, 500)}
					alt="Current artwork"
					loading="lazy"
					decoding="async"
				/>
			{/if}
			<label>
				Artwork
				<input {...editRelease.fields.releaseArtwork.as('file')} disabled={editPending} />
			</label>
			{#if artworkProblem}
				<p class="error">{artworkProblem}</p>
			{/if}
			<label>
				Title
				<input
					{...editRelease.fields.releaseName.as('text', release.title)}
					disabled={editPending}
				/>
			</label>
			<label>
				Type
				<select
					{...editRelease.fields.releaseType.as('select', release.release_type)}
					disabled={editPending}
				>
					<option value="album">Album</option>
					<option value="ep">EP</option>
					<option value="single">Single</option>
				</select>
			</label>
			<label>
				Release date
				<input
					{...editRelease.fields.releaseDate.as('date', release.release_date)}
					disabled={editPending}
				/>
			</label>
			<label>
				Genres
				<input
					{...editRelease.fields.releaseGenres.as('text', release.genres?.join(', ') ?? '')}
					disabled={editPending}
					placeholder="e.g. Rock, Folk, Ambient"
				/>
			</label>

			<button type="submit" class="default-button" disabled={editPending || !!artworkProblem}>
				{editPending ? 'Saving...' : 'Save changes'}
			</button>
		</form>
	</div>

	<div class="release-tracks-form">
		<div class="track-listing">
			<h4>Tracks on this release</h4>
			{#if reorderError}
				<p class="error">{reorderError}</p>
			{/if}
			{#if orderedTracks.length === 0}
				<p>No tracks added yet.</p>
			{:else}
				{#each orderedTracks as track, i (track.id)}
					<div class="track-row">
						<span class="track-title">{i + 1}. {track.title}</span>
						<MoveButtons
							label={track.title}
							index={i}
							count={orderedTracks.length}
							disabled={reordering || removingTrackId !== null}
							onMove={(direction) => handleMove(i, direction)}
						/>
						<button
							type="button"
							class="default-button"
							disabled={reordering || removingTrackId !== null}
							onclick={() => handleRemove(track.id)}
						>
							{removingTrackId === track.id ? 'Removing...' : 'Remove'}
						</button>
					</div>
				{/each}
			{/if}
		</div>

		<h4>Add a track</h4>
		{#if unassignedTracks.length === 0}
			<p>All of your tracks are already on this release.</p>
		{:else}
			<form
				{...addTrackToRelease.enhance(async ({ element, submit }) => {
					if (await submit()) {
						element.reset();
						onTracksChanged();
					}
				})}
				class:pending={addPending}
			>
				<input {...addTrackToRelease.fields.releaseId.as('hidden', release.id)} />
				<label>
					Track
					<select {...addTrackToRelease.fields.trackId.as('select')} disabled={addPending}>
						{#each unassignedTracks as track (track.id)}
							<option value={track.id}>{track.title}</option>
						{/each}
					</select>
				</label>
				<label>
					Track number
					<input
						{...addTrackToRelease.fields.trackNumber.as('number', nextTrackNumber)}
						disabled={addPending}
					/>
				</label>
				<button type="submit" class="default-button" disabled={addPending}>
					{addPending ? 'Adding...' : 'Add track'}
				</button>
			</form>
		{/if}
	</div>
</div>

<style>
	form.pending {
		opacity: 0.6;
		pointer-events: none;
		cursor: wait;
		transition: opacity 0.2s ease;
	}
	.track-listing {
		margin-bottom: 2rem;
	}
	.track-row {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.25rem 0;
	}
	.track-title {
		flex: 1;
	}
	.error {
		color: rgb(255, 162, 162);
	}
	img {
		max-width: 300px;
		border-radius: 4px;
	}
	.release-forms {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		@media (min-width: 600px) {
			flex-direction: row;
			gap: 2rem;
		}
		/* Children have min width of 300px */
		> * {
			min-width: 500px;
		}
	}
</style>
