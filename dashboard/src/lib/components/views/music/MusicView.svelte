<script lang="ts">
	import Card from '../../layout/Card.svelte';
	import AddReleaseForm from '../../forms/AddReleaseForm.svelte';
	import EditReleaseForm from '../../forms/EditReleaseForm.svelte';
	import UploadTrackForm from '../../forms/UploadTrackForm.svelte';
	import EditTrackForm from '../../forms/EditTrackForm.svelte';
	import ReleaseInfo from './ReleaseInfo.svelte';
	import CreditRequests from './CreditRequests.svelte';
	import type { Artist, ArtistCredit, ReleaseHydrated, Track } from '@soli/shared/types';
	import TrackInfo from './TrackInfo.svelte';
	import { ButtonWrapper } from '@soli/shared/components';
	import { getArtistReleases, getArtistTracks } from '$lib/remote-functions/artist.remote';

	const {
		activeArtist,
		activeArtistSongs,
		activeArtistReleases,
		activeArtistCredits,
		onTrackDeleted,
		onReleaseDeleted,
		onCreditsChanged
	}: {
		activeArtist: Artist;
		activeArtistSongs: Track[];
		activeArtistReleases: ReleaseHydrated[];
		activeArtistCredits: ArtistCredit[];
		onTrackDeleted: () => void;
		onReleaseDeleted: () => void;
		onCreditsChanged: () => void;
	} = $props();

	type ActiveForm =
		| { type: 'addRelease' }
		| { type: 'uploadTrack' }
		| { type: 'editTrack'; trackId: string }
		| { type: 'editRelease'; releaseId: string }
		| undefined;

	let activeForm: ActiveForm = $state(undefined);

	// Always look up the live release so the form reflects refreshed data
	const editingRelease = $derived.by(() => {
		if (activeForm?.type !== 'editRelease') return undefined;
		const releaseId = activeForm.releaseId;
		return activeArtistReleases.find((r) => r.id === releaseId);
	});

	const editingTrack = $derived.by(() => {
		if (activeForm?.type !== 'editTrack') return undefined;
		const trackId = activeForm.trackId;
		return activeArtistSongs.find((t) => t.id === trackId);
	});

	const closeForm = () => (activeForm = undefined);

	const refreshReleases = () => getArtistReleases(activeArtist.id).refresh();
	const refreshTracks = () => getArtistTracks(activeArtist.id).refresh();

	let notice = $state<string | null>(null);
	let noticeTimeout: ReturnType<typeof setTimeout>;

	const showNotice = (message: string) => {
		notice = message;
		clearTimeout(noticeTimeout);
		noticeTimeout = setTimeout(() => (notice = null), 4000);
	};
</script>

<div class="dashboard">
	{#if notice}
		<div class="notice" role="status">{notice}</div>
	{/if}
	{#if activeForm}
		<div class="form-wrapper">
			<div class="close-form-button">
				<ButtonWrapper label="Close form" onClickFunction={closeForm}>
					<Card>Close form</Card>
				</ButtonWrapper>
			</div>
			{#if activeForm.type === 'addRelease'}
				<AddReleaseForm
					artistId={activeArtist.id}
					availableTracks={activeArtistSongs}
					onTracksUploaded={refreshTracks}
					onReleaseAdded={({ trackCount, failedTrackCount }) => {
						refreshReleases();
						refreshTracks();
						closeForm();
						showNotice(
							failedTrackCount > 0
								? `Release added, but ${failedTrackCount} track${failedTrackCount > 1 ? 's' : ''} could not be added to it. Add ${failedTrackCount > 1 ? 'them' : 'it'} by editing the release.`
								: trackCount > 0
									? `Release added with ${trackCount} track${trackCount > 1 ? 's' : ''}`
									: 'Release added'
						);
					}}
				/>
			{:else if activeForm.type === 'uploadTrack'}
				<UploadTrackForm
					artistId={activeArtist.id}
					onTracksUploaded={(count, allDone) => {
						refreshTracks();
						showNotice(count === 1 ? '1 track uploaded' : `${count} tracks uploaded`);
						if (allDone) closeForm();
					}}
				/>
			{:else if activeForm.type === 'editTrack' && editingTrack}
				<!-- Keyed so picking a different track starts the form fresh -->
				{#key editingTrack.id}
					<EditTrackForm
						track={editingTrack}
						onTrackUpdated={(message) => {
							refreshTracks();
							// Releases list their tracks by title too
							refreshReleases();
							closeForm();
							showNotice(message);
						}}
					/>
				{/key}
			{:else if activeForm.type === 'editRelease' && editingRelease}
				<EditReleaseForm
					release={editingRelease}
					availableTracks={activeArtistSongs}
					onReleaseUpdated={() => {
						refreshReleases();
						closeForm();
					}}
					onTracksChanged={() => {
						refreshReleases();
						refreshTracks();
					}}
				/>
			{/if}
		</div>
	{:else}
		<div class="music-view">
			<div class="releases-list">
				<div class="section-header">
					<h2>Releases ({activeArtistReleases.length})</h2>
					<ButtonWrapper
						label="Add release"
						onClickFunction={() => (activeForm = { type: 'addRelease' })}
					>
						<Card>Add release</Card>
					</ButtonWrapper>
				</div>
				{#each activeArtistReleases as release}
					<Card>
						<ReleaseInfo
							{release}
							{onReleaseDeleted}
							onEditRelease={() => (activeForm = { type: 'editRelease', releaseId: release.id })}
						/>
					</Card>
				{/each}
			</div>
			<div class="songs-list">
				<div class="section-header">
					<h2>Songs ({activeArtistSongs.length})</h2>
					<ButtonWrapper
						label="Upload track(s)"
						onClickFunction={() => (activeForm = { type: 'uploadTrack' })}
					>
						<Card>Upload track (s)</Card>
					</ButtonWrapper>
				</div>
				{#each activeArtistSongs as song}
					<Card>
						<TrackInfo
							{song}
							{onTrackDeleted}
							onEditTrack={() => (activeForm = { type: 'editTrack', trackId: song.id })}
						/>
					</Card>
				{/each}
			</div>
			<div class="credits-list">
				<CreditRequests
					{activeArtist}
					credits={activeArtistCredits}
					onChanged={(message) => {
						onCreditsChanged();
						showNotice(message);
					}}
				/>
			</div>
		</div>
	{/if}
</div>

<style>
	.dashboard {
		display: flex;
		flex-direction: column;
		justify-content: space-around;
		gap: 2rem;
	}
	.music-view {
		display: flex;
		flex-direction: row;
		justify-content: flex-start;
		gap: 2rem;
	}
	.section-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	.releases-list,
	.songs-list {
		max-width: 600px;
	}
	.releases-list {
		flex: 2;
	}
	.songs-list {
		flex: 1;
	}
	.form-wrapper {
		position: relative;
	}
	.close-form-button {
		position: absolute;
		top: 0;
		right: 0;
	}
	.notice {
		padding: 0.75rem 1rem;
		border-radius: 4px;
		background-color: #2f4f3a;
		color: white;
	}
</style>
