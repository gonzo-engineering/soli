<script lang="ts">
	import type { Listener, TrackHydrated } from '@soli/shared/types';
	import { ButtonWrapper, Icon, PopupWrapper } from '@soli/shared/components';
	import { prettifyDuration } from '@soli/shared/utils';

	import ReleaseTrackButton from './ReleaseTrackButton.svelte';
	import TrackLikeButton from './TrackLikeButton.svelte';
	import { addTrackToMixtape, getMyMixtapes } from '$lib/remote-functions/mixtapes.remote';

	const {
		i = undefined,
		track,
		showReleaseAndArtist = false,
		userProfile,
		releaseIsNotOutYet = false
	}: {
		i?: number;
		track: TrackHydrated;
		showReleaseAndArtist: boolean;
		userProfile: Listener;
		releaseIsNotOutYet?: boolean;
	} = $props();

	let popupMenuOpen = $state(false);

	// Only asked for once the options are opened, so listing tracks never costs a mixtapes request
	const mixtapes = $derived(popupMenuOpen ? getMyMixtapes() : null);
</script>

<tr>
	<td>{i || ''}</td>
	<td><div class="track-title">{track.title}</div></td>
	{#if showReleaseAndArtist}
		<td class="hide-on-mobile"
			><a href={`/releases/${track.release.id}`}>{track.release.title}</a></td
		>
		<td><a href={`/artists/${track.artist.id}`}>{track.artist.name}</a></td>
	{/if}
	<td>{prettifyDuration(track.duration_seconds)}</td>
	<td class="play-button-container">
		<ReleaseTrackButton {track} release={track.release} {userProfile} {releaseIsNotOutYet} />
	</td>
	{#if userProfile && !releaseIsNotOutYet}
		<td>
			<TrackLikeButton trackID={track.id} />
		</td>
		<td>
			<ButtonWrapper label="More options" onClickFunction={() => (popupMenuOpen = !popupMenuOpen)}>
				<Icon key="threeDots" size={20} />
			</ButtonWrapper>
		</td>
	{/if}
</tr>

{#if popupMenuOpen}
	<PopupWrapper bind:popupMenuOpen>
		<div>
			<h3>Track options for "{track.title}"</h3>
			<form {...addTrackToMixtape}>
				<label
					>Add to mixtape:
					<select {...addTrackToMixtape.fields.mixtapeId.as('select')}>
						<option value="" disabled selected>Select a mixtape</option>
						{#each mixtapes?.current ?? [] as mixtape}
							<option value={mixtape.id}>{mixtape.name}</option>
						{/each}
					</select>
				</label>
				<input {...addTrackToMixtape.fields.trackId.as('hidden', track.id)} />
				<button type="submit">Add</button>
			</form>
		</div>
	</PopupWrapper>
{/if}

<style>
	.track-title {
		max-width: 50cqw;
		overflow-wrap: anywhere;
	}
	tr {
		line-height: 1.1;
	}
	tr:not(:last-child) {
		border-bottom: 1px solid gray;
	}
	.hide-on-mobile {
		display: none;
	}
	@media (min-width: 640px) {
		.hide-on-mobile {
			display: table-cell;
		}
	}
	@media (min-width: 900px) {
		td {
			padding-block: 0.3rem;
		}
	}
</style>
