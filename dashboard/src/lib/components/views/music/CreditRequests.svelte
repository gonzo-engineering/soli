<script lang="ts">
	import Card from '../../layout/Card.svelte';
	import { apiRequest } from '$lib/authed-api';
	import type { Artist, ArtistCredit, TrackArtistStatus } from '@soli/shared/types';

	const {
		activeArtist,
		credits,
		onChanged
	}: {
		activeArtist: Artist;
		credits: ArtistCredit[];
		onChanged: (message: string) => void;
	} = $props();

	let busyTrackId = $state<string | null>(null);
	let error = $state<string | null>(null);

	// What needs an answer first
	const ORDER: Record<TrackArtistStatus, number> = { pending: 0, accepted: 1, declined: 2 };
	const sorted = $derived(
		[...credits].sort(
			(a, b) => ORDER[a.status] - ORDER[b.status] || b.created_at.localeCompare(a.created_at)
		)
	);
	const pendingCount = $derived(credits.filter((credit) => credit.status === 'pending').length);

	const answer = async (credit: ArtistCredit, status: 'accepted' | 'declined') => {
		busyTrackId = credit.track.id;
		error = null;
		try {
			await apiRequest(
				`/tracks/${credit.track.id}/artists/${activeArtist.id}`,
				'PATCH',
				{ status },
				'Could not save your answer'
			);
			onChanged(
				status === 'accepted'
					? 'Credit accepted'
					: credit.status === 'accepted'
						? 'Credit removed'
						: 'Credit declined'
			);
		} catch (err) {
			console.error(err);
			error = err instanceof Error ? err.message : 'Could not save your answer';
		} finally {
			busyTrackId = null;
		}
	};
</script>

{#if credits.length > 0}
	<div class="credits">
		<h2>Credits{pendingCount > 0 ? ` (${pendingCount} waiting)` : ''}</h2>
		{#if error}
			<p class="error" role="alert">{error}</p>
		{/if}
		{#each sorted as credit (credit.track.id)}
			<Card>
				<div class="credit">
					<div>
						<div>
							“{credit.track.title}” by
							<a href={`https://soli.network/artists/${credit.track.artist.id}`} target="_blank"
								>{credit.track.artist.name}</a
							>
						</div>
						<small class={credit.status}>
							{credit.status === 'pending'
								? 'Waiting for your answer'
								: credit.status === 'accepted'
									? 'Accepted'
									: 'Declined'}
						</small>
					</div>
					<div class="actions">
						{#if credit.status !== 'accepted'}
							<button
								type="button"
								class="default-button"
								disabled={busyTrackId === credit.track.id}
								onclick={() => answer(credit, 'accepted')}
							>
								Accept
							</button>
						{/if}
						{#if credit.status !== 'declined'}
							<button
								type="button"
								class="default-button"
								disabled={busyTrackId === credit.track.id}
								onclick={() => answer(credit, 'declined')}
							>
								{credit.status === 'accepted' ? 'Remove' : 'Decline'}
							</button>
						{/if}
					</div>
				</div>
			</Card>
		{/each}
	</div>
{/if}

<style>
	.credits {
		max-width: 600px;
	}
	.credit {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 1rem;
	}
	.actions {
		display: flex;
		gap: 0.5rem;
	}
	.hint {
		opacity: 0.7;
		font-size: 0.85rem;
	}
	.pending {
		color: var(--color-soli-yellow);
	}
	.declined {
		opacity: 0.7;
	}
	.error {
		color: rgb(255, 162, 162);
	}
</style>
