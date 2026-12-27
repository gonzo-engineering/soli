<script lang="ts">
	import { apiRequest } from '$lib/authed-api';
	import { getAllArtists, getTrackCredits } from '$lib/remote-functions/credits.remote';
	import type { Artist, Track, TrackArtistStatus } from '@soli/shared/types';

	const { track }: { track: Track } = $props();

	const credits = $derived(await getTrackCredits(track.id));
	const artists = $derived(await getAllArtists());

	let search = $state('');
	let busy = $state(false);
	let error = $state<string | null>(null);

	const STATUS_LABELS: Record<TrackArtistStatus, string> = {
		pending: 'Waiting for them to accept',
		accepted: 'Accepted',
		declined: 'Declined'
	};

	// Who can still be credited: not the track's own artist, and not anyone already on the list. A
	// declined credit stays on the list, as an artist who said no can't be added again.
	const matches = $derived.by(() => {
		const term = search.trim().toLowerCase();
		if (!term) return [];
		const credited = new Set(credits.map((credit) => credit.artist_id));
		return artists
			.filter(
				(artist) =>
					artist.id !== track.artist_id &&
					!credited.has(artist.id) &&
					artist.name.toLowerCase().includes(term)
			)
			.slice(0, 6);
	});

	// Runs a change, then reloads the list. Shows the API's own message if it is refused.
	const change = async (work: () => Promise<unknown>, fallback: string) => {
		busy = true;
		error = null;
		try {
			await work();
			await getTrackCredits(track.id).refresh();
		} catch (err) {
			console.error(err);
			error = err instanceof Error ? err.message : fallback;
		} finally {
			busy = false;
		}
	};

	const addCredit = (artist: Artist) =>
		change(async () => {
			await apiRequest(
				`/tracks/${track.id}/artists`,
				'POST',
				{ artistId: artist.id },
				'Could not add the credit'
			);
			search = '';
		}, 'Could not add the credit');

	const removeCredit = (artistId: string) =>
		change(
			() =>
				apiRequest(
					`/tracks/${track.id}/artists/${artistId}`,
					'DELETE',
					undefined,
					'Could not remove the credit'
				),
			'Could not remove the credit'
		);
</script>

<section>
	<h4>Credited artists</h4>
	<p class="hint">
		Other artists on this track. Each one has to accept before they are shown as credited. Credits
		don't change who gets paid yet.
	</p>

	{#if error}
		<p class="error" role="alert">{error}</p>
	{/if}

	{#if credits.length > 0}
		<ul class="credits">
			{#each credits as credit (credit.artist_id)}
				<li>
					<div>
						<div>{credit.artist.name}</div>
						<small class={credit.status}>{STATUS_LABELS[credit.status]}</small>
					</div>
					{#if credit.status === 'declined'}
						<small class="hint">Can't be added again</small>
					{:else}
						<button
							type="button"
							class="default-button"
							disabled={busy}
							onclick={() => removeCredit(credit.artist_id)}
						>
							Remove
						</button>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}

	<label>
		Credit an artist
		<input
			type="search"
			placeholder="Search for an artist"
			autocomplete="off"
			bind:value={search}
			disabled={busy}
		/>
	</label>
	{#if matches.length > 0}
		<ul class="matches">
			{#each matches as artist (artist.id)}
				<li>
					<span>{artist.name}</span>
					<button
						type="button"
						class="default-button"
						disabled={busy}
						onclick={() => addCredit(artist)}
					>
						Credit
					</button>
				</li>
			{/each}
		</ul>
	{:else if search.trim() !== ''}
		<small class="hint">No artists to credit match that.</small>
	{/if}
</section>

<style>
	section {
		margin-top: 1.5rem;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	h4 {
		margin: 0;
	}
	ul {
		list-style: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	li {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 1rem;
	}
	.hint {
		opacity: 0.7;
		font-size: 0.85rem;
		margin: 0;
	}
	.pending {
		opacity: 0.7;
	}
	.declined {
		color: rgb(255, 162, 162);
	}
	.error {
		color: rgb(255, 162, 162);
		margin: 0;
	}
</style>
