<script lang="ts">
	import BreadcrumbLinks from '$lib/components/layout/BreadcrumbLinks.svelte';
	import GridWrapper from '$lib/components/GridWrapper.svelte';
	import ReleaseCard from '$lib/components/ReleaseCard.svelte';
	import { getLikedReleases } from '$lib/remote-functions/user.remote';
	import { makeImageLink } from '$lib/utils';

	// A query, not layout data, so removing a release from the collection updates this list
	const likedReleases = $derived(await getLikedReleases());
</script>

<svelte:head>
	<title>My collection · Soli</title>
	<meta name="description" content="The releases I've added to my collection on Soli." />
</svelte:head>

<BreadcrumbLinks breadcrumbs={[{ link: '/me', label: 'Me' }]} />

<h2>My collection</h2>

{#if likedReleases.length > 0}
	<GridWrapper gridItemSize="150px" gridGap="20px">
		{#each likedReleases as release (release.id)}
			<ReleaseCard
				link={`/releases/${release.id}`}
				name={release.title}
				artist={release.artist.name}
				coverArt={makeImageLink(release.artwork_ipfs_cid, 200)}
				releaseDate={release.release_date}
			/>
		{/each}
	</GridWrapper>
{:else}
	<p>
		Nothing here yet. Tap the heart on any <a href="/releases">release</a> to add it to your collection.
	</p>
{/if}
