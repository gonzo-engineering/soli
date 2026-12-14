<script lang="ts">
	import BreadcrumbLinks from '$lib/components/layout/BreadcrumbLinks.svelte';
	import TracksTable from '$lib/components/releases/TracksTable.svelte';
	import { getLikedTracks } from '$lib/remote-functions/user.remote';
	import type { TrackHydrated } from '@soli/shared/types';

	let { data } = $props();

	// TODO: Handle this upstream, maybe defer to the most recent parent release
	// If there are multiple tracks with the same ID, we only want to show one
	const withoutDuplicates = (tracks: TrackHydrated[]) => {
		const uniqueTrackIds = new Set<string>();
		return tracks.filter((track) => {
			if (uniqueTrackIds.has(track.id)) {
				return false;
			}
			uniqueTrackIds.add(track.id);
			return true;
		});
	};

	// A query, not layout data, so un-liking here updates this list in the same request
	const likedTracks = $derived(withoutDuplicates(await getLikedTracks()));
</script>

<svelte:head>
	<title>My liked tracks · Soli</title>
	<meta name="description" content="Browse your liked tracks on Soli." />
</svelte:head>

<BreadcrumbLinks breadcrumbs={[{ link: '/me', label: 'Me' }]} />

<h2>My liked tracks</h2>

{#if data.profileData}
	<TracksTable
		tracks={likedTracks}
		showReleaseAndArtist={true}
		userProfile={data.profileData}
		userMixtapes={data.mixtapes}
	/>
{/if}
