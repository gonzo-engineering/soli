<script lang="ts">
	import type { Listener, MixtapeHydrated, TrackHydrated } from '@soli/shared/types';
	import TrackTableRow from './TracksTableRow.svelte';

	const {
		tracks,
		userProfile,
		userMixtapes,
		showReleaseAndArtist = false,
		releaseIsNotOutYet = false
	}: {
		tracks: TrackHydrated[];
		userProfile: Listener;
		userMixtapes: MixtapeHydrated[];
		showReleaseAndArtist?: boolean;
		releaseIsNotOutYet?: boolean;
	} = $props();
</script>

<div class="table-wrapper">
	<table>
		<thead>
			<tr>
				<th>#</th>
				<th>Track</th>
				{#if showReleaseAndArtist}
					<th class="hide-on-mobile">Release</th>
					<th>Artist</th>
				{/if}
				<th>Duration</th>
				<th></th>
				{#if userProfile}
					<th></th>
					<th></th>
				{/if}
			</tr>
		</thead>
		<tbody>
			{#each tracks as track, i}
				<TrackTableRow
					i={i + 1}
					{track}
					{showReleaseAndArtist}
					{userProfile}
					mixtapes={userMixtapes}
					{releaseIsNotOutYet}
				/>
			{/each}
		</tbody>
	</table>
</div>

<style>
	/* Lets the track title cap itself at a share of the table's width (see TracksTableRow) */
	.table-wrapper {
		container-type: inline-size;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		text-align: left;
	}
	th {
		font-weight: 500;
	}
	.hide-on-mobile {
		display: none;
	}
	@media (min-width: 640px) {
		.hide-on-mobile {
			display: table-cell;
		}
	}
</style>
