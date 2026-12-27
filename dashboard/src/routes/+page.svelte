<script lang="ts">
	import type { Artist, ReleaseHydrated, StreamLog, Track } from '@soli/shared/types';
	import { dashboardState } from '$lib/state.svelte';
	import ProfileView from '$lib/components/views/profile/ProfileView.svelte';
	import StatsView from '$lib/components/views/stats/StatsView.svelte';
	import PayoutsView from '$lib/components/views/payouts/PayoutsView.svelte';
	import MusicView from '$lib/components/views/music/MusicView.svelte';
	import { getArtistReleases, getArtistTracks } from '$lib/remote-functions/artist.remote';
	import { getArtistCredits } from '$lib/remote-functions/credits.remote';
	import { getArtistStreams } from '$lib/remote-functions/stats.remote';
	import LabelView from '$lib/components/views/label/LabelView.svelte';
	import { APP_BASE } from '$lib/config';

	let {
		data
	}: {
		data: {
			artists: Artist[];
			songs: Track[];
			releases: ReleaseHydrated[];
			streams: StreamLog[];
		};
	} = $props();

	let activeArtist: Artist | null = $derived(
		data.artists.find((artist) => artist.id === dashboardState.activeArtist?.id) || null
	);
	let activeArtistSongs = $derived(activeArtist ? await getArtistTracks(activeArtist.id) : []);
	let activeArtistReleases = $derived(activeArtist ? await getArtistReleases(activeArtist.id) : []);
	let activeArtistStreams = $derived(activeArtist ? await getArtistStreams(activeArtist.id) : []);
	let activeArtistCredits = $derived(activeArtist ? await getArtistCredits(activeArtist.id) : []);
</script>

<svelte:head>
	<title>Dashboard · Soli</title>
	<meta name="description" content="Upload and manage your music." />
</svelte:head>

<div>
	{#if activeArtist}
		{#if dashboardState.activeSection === 'music'}
			<MusicView
				{activeArtist}
				{activeArtistSongs}
				{activeArtistReleases}
				{activeArtistCredits}
				onReleaseDeleted={() => getArtistReleases(activeArtist!.id).refresh()}
				onTrackDeleted={() => getArtistTracks(activeArtist!.id).refresh()}
				onCreditsChanged={() => getArtistCredits(activeArtist!.id).refresh()}
			/>
		{:else if dashboardState.activeSection === 'profile'}
			<ProfileView {activeArtist} />
		{:else if dashboardState.activeSection === 'stats'}
			<StatsView streams={activeArtistStreams} />
		{:else if dashboardState.activeSection === 'payouts'}
			<PayoutsView {activeArtist} />
		{/if}
	{:else if dashboardState.activeLabel}
		{#if dashboardState.activeSection === 'profile'}
			<LabelView activeLabel={dashboardState.activeLabel} />
		{:else if dashboardState.activeSection === 'artists'}
			<div class="label-artists">
				<h2>Artists on your label</h2>
				{#if dashboardState.activeLabel.artists.length > 0}
					<ul>
						{#each dashboardState.activeLabel.artists as artist}
							<li><a href={`${APP_BASE}/artist/${artist.id}`} target="_blank">{artist.name}</a></li>
						{/each}
					</ul>
				{:else}
					<p>You don't have any artists linked to your label yet.</p>
				{/if}
			</div>
		{/if}
	{:else}
		<div class="no-selection">
			<h2>Welcome to your dashboard</h2>
			<p>Please select an artist or label from the sidebar to get started.</p>
		</div>
	{/if}
</div>
