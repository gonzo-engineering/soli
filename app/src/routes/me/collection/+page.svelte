<script lang="ts">
	import type { ReleaseHydrated } from '@soli/shared/types';
	import BreadcrumbLinks from '#lib/components/layout/BreadcrumbLinks.svelte';
	import GridWrapper from '#lib/components/GridWrapper.svelte';
	import ReleaseCard from '#lib/components/ReleaseCard.svelte';
	import { makeImageLink } from '#lib/utils/index.js';

	let { data }: { data: { likedReleases: ReleaseHydrated[] } } = $props();
</script>

<svelte:head>
	<title>My collection · Soli</title>
	<meta name="description" content="The releases I've added to my collection on Soli." />
</svelte:head>

<BreadcrumbLinks breadcrumbs={[{ link: '/me', label: 'Me' }]} />

<h2>My collection</h2>

{#if data.likedReleases.length > 0}
	<GridWrapper gridItemSize="150px" gridGap="20px">
		{#each data.likedReleases as release (release.id)}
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
