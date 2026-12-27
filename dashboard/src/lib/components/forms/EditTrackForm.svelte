<script lang="ts">
	import { apiRequest } from '$lib/authed-api';
	import type { Track } from '@soli/shared/types';
	import TrackCredits from './TrackCredits.svelte';
	import { formatIsrc, normaliseIsrc, prettifyDuration } from '@soli/shared/utils';

	const { track, onTrackUpdated }: { track: Track; onTrackUpdated: (message: string) => void } =
		$props();

	// What the artist has typed. Until they type, the field shows the track's current title.
	let titleDraft = $state<string>();
	const title = $derived(titleDraft ?? track.title);

	let isrc = $state('');
	let saving = $state(false);
	let error = $state<string | null>(null);

	const isrcProblem = $derived(
		isrc.trim() !== '' && !normaliseIsrc(isrc)
			? 'Not a valid ISRC. It should look like GB-ABC-24-00123.'
			: null
	);

	const handleSubmit = async (e: SubmitEvent) => {
		e.preventDefault();
		error = null;

		const newTitle = title.trim();
		if (!newTitle) {
			error = 'A track needs a title.';
			return;
		}
		if (isrcProblem) {
			error = isrcProblem;
			return;
		}

		const renaming = newTitle !== track.title;
		const addingIsrc = isrc.trim() !== '';
		if (!renaming && !addingIsrc) {
			error = 'Nothing to change yet.';
			return;
		}

		saving = true;
		try {
			await apiRequest(
				`/tracks/${track.id}`,
				'PATCH',
				{ ...(renaming && { title: newTitle }), ...(addingIsrc && { isrc: isrc.trim() }) },
				'Could not save the track'
			);
			onTrackUpdated(
				renaming && addingIsrc ? 'Track updated' : renaming ? 'Track renamed' : 'ISRC added'
			);
		} catch (err) {
			console.error(err);
			error = err instanceof Error ? err.message : 'Could not save the track';
		} finally {
			saving = false;
		}
	};
</script>

<h3>Edit track</h3>

<dl class="details">
	<dt>Length</dt>
	<dd>{prettifyDuration(track.duration_seconds)}</dd>
	<dt>ISRC</dt>
	<dd class="isrc">{track.isrc ? formatIsrc(track.isrc) : 'None yet'}</dd>
</dl>

<form onsubmit={handleSubmit}>
	{#if error}
		<p class="error">{error}</p>
	{/if}
	<label>
		Title
		<input
			type="text"
			autocomplete="off"
			bind:value={() => title, (value) => (titleDraft = value)}
			disabled={saving}
		/>
	</label>

	{#if track.isrc}
		<p class="hint">This track's ISRC is set and can't be changed.</p>
	{:else}
		<label>
			Add an ISRC
			<input
				type="text"
				class="isrc"
				placeholder="e.g. GB-ABC-24-00123"
				maxlength="20"
				autocomplete="off"
				spellcheck="false"
				bind:value={isrc}
				disabled={saving}
			/>
		</label>
		{#if isrcProblem}
			<small class="error">{isrcProblem}</small>
		{/if}
	{/if}

	<button type="submit" class="default-button" disabled={saving}
		>{saving ? 'Saving...' : 'Save changes'}</button
	>
</form>

<TrackCredits {track} />

<style>
	.details {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: 0.25rem 1rem;
		margin: 0 0 0.75rem;
	}
	dt {
		opacity: 0.7;
	}
	dd {
		margin: 0;
	}
	.isrc {
		font-family: monospace;
	}
	.hint {
		opacity: 0.7;
		font-size: 0.85rem;
	}
	.error {
		color: rgb(255, 162, 162);
	}
</style>
