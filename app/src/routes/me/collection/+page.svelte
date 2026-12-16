<script lang="ts">
	import BreadcrumbLinks from '$lib/components/layout/BreadcrumbLinks.svelte';
	import GridWrapper from '$lib/components/GridWrapper.svelte';
	import ReleaseCard from '$lib/components/ReleaseCard.svelte';
	import { getFollowedArtistIds, getLikedReleases } from '$lib/remote-functions/user.remote';
	import { makeImageLink } from '$lib/utils';
	import CircleCard from '$lib/components/CircleCard.svelte';

	const { data } = $props();

	const likedReleases = $derived(await getLikedReleases());
	const followedIds = $derived(await getFollowedArtistIds());
	const followedArtists = $derived(
		data.artists.filter((artist) => followedIds.includes(artist.id))
	);
</script>

<svelte:head>
	<title>My collection · Soli</title>
	<meta name="description" content="The releases I've added to my collection on Soli." />
</svelte:head>

<BreadcrumbLinks breadcrumbs={[{ link: '/me', label: 'Me' }]} />

<h2>My collection</h2>

<section>
	<h3>Liked releases</h3>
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
</section>

 <section>
	<div class="liked-tracks-link"><a href="/me/liked-tracks"><h3>Liked tracks</h3></a> →</div>
</section>

<section>
	<h3>Followed artists</h3>
	{#if followedArtists.length > 0}
		<GridWrapper>
			{#each followedArtists as artist}
				<CircleCard
					name={artist.name}
					image={artist.image_ipfs_cid ? makeImageLink(artist.image_ipfs_cid, 200) : undefined}
					link={`/artists/${artist.id}`}
				/>
			{/each}
		</GridWrapper>
	{:else}
		<p>You are not following any artists yet.</p>
	{/if}
</section>

<style>
	section {
		margin-bottom: 2rem;
	}
	h3 {
		margin-bottom: 1rem;
	}
	.liked-tracks-link {
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
	}
</style>
