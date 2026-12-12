<script lang="ts">
	import { API_BASE } from '#lib/config.js';
	import type { Track } from '@soli/shared/types';
	import { formatIsrc, normaliseIsrc, prettifyDuration } from '@soli/shared/utils';

	const { track, onTrackUpdated }: { track: Track; onTrackUpdated: () => void } = $props();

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

		if (isrc.trim() === '') {
			error = 'Enter an ISRC to add.';
			return;
		}
		if (isrcProblem) {
			error = isrcProblem;
			return;
		}

		saving = true;
		try {
			const response = await fetch(`${API_BASE}/tracks/${track.id}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ isrc: isrc.trim() })
			});
			if (!response.ok) {
				const data = await response.json().catch(() => ({}));
				throw new Error(data.error ?? 'Could not save the ISRC');
			}
			onTrackUpdated();
		} catch (err) {
			console.error(err);
			error = err instanceof Error ? err.message : 'Could not save the ISRC';
		} finally {
			saving = false;
		}
	};
</script>

<h3>Edit track</h3>

<dl class="details">
	<dt>Title</dt>
	<dd>{track.title}</dd>
	<dt>Length</dt>
	<dd>{prettifyDuration(track.duration_seconds)}</dd>
	<dt>ISRC</dt>
	<dd class="isrc">{track.isrc ? formatIsrc(track.isrc) : 'None yet'}</dd>
</dl>
<p class="hint">A track's title can't be changed once it's uploaded.</p>

{#if track.isrc}
	<p class="hint">This track's ISRC is set and can't be changed.</p>
{:else}
	<form onsubmit={handleSubmit}>
		{#if error}
			<p class="error">{error}</p>
		{/if}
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
		<button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save ISRC'}</button>
	</form>
{/if}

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
