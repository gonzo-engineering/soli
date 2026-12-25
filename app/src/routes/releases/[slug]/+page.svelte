<script lang="ts">
	import { ButtonWrapper } from '@soli/shared/components';
	import { formatReleaseType } from '@soli/shared/utils';
	import type { ReleaseHydrated } from '@soli/shared/types';

	import { makeImageLink } from '$lib/utils';
	import TracksTable from '$lib/components/releases/TracksTable.svelte';
	import { userState, type UserData } from '$lib/global/state.svelte';
	import TagsGrid from '$lib/components/tags/TagsGrid.svelte';
	import ReleaseLikeButton from '$lib/components/releases/ReleaseLikeButton.svelte';
	import BreadcrumbLinks from '$lib/components/layout/BreadcrumbLinks.svelte';
	import { setActiveSong } from '$lib/utils/audio-playback';
	import ReleaseArtwork from '$lib/components/ReleaseArtwork.svelte';

	let {
		data
	}: {
		data: UserData & {
			release: ReleaseHydrated;
		};
	} = $props();

	let release = $derived(data.release);

	let isUpcoming = $derived(new Date(release.release_date) > new Date());
</script>

<svelte:head>
	<title>{release.title} · {release.artist.name} · Soli</title>
	<meta
		name="description"
		content={`The release page for '${release.title}' by ${release.title}.`}
	/>
</svelte:head>

<BreadcrumbLinks breadcrumbs={[{ link: '/releases', label: 'Releases' }]} />

<div class="release-page">
	<div class="release-top">
		{#if isUpcoming}
			<div class="upcoming-release-indicator">
				Out {new Date(release.release_date).toLocaleDateString()}
			</div>
		{/if}
		<div class="release-header">
			<div>
				<h2>{release.title}</h2>
				<div>
					<a href={`/artists/${release.artist_id}`}>{release.artist.name}</a>
				</div>
			</div>
			{#if data.profileData}
				<ReleaseLikeButton releaseId={release.id} />
			{/if}
		</div>
	</div>

	<div class="release-left">
		<ReleaseArtwork
			name={release.title}
			artist={release.artist.name}
			imageSrc={makeImageLink(release.artwork_ipfs_cid, 500)}
			loading="eager"
		/>

		{#if data.profileData && !isUpcoming}
			<ButtonWrapper
				label="Play full release"
				onClickFunction={() => {
					setActiveSong(
						release.tracks[0],
						release,
						data.profileData.tokens_balance,
						data.profileData.pay_per_stream
					);
					userState.autoPlay = true;
				}}
			>
				<div class="play-full-release-button">
					Play full {release.release_type === 'ep' ? 'EP' : release.release_type}
				</div>
			</ButtonWrapper>
		{/if}

		{#if data.linkedArtists.find((artist) => artist.id === release.artist_id)}
			<div class="linked-artist-indicator">
				You will not be charged for streaming this release because you are linked to (or may even
				be) the artist!
			</div>
		{/if}

		<div class="release-info">
			{#if !isUpcoming}
				<div>
					{formatReleaseType(release.release_type)} released {new Date(
						release.release_date
					).toLocaleDateString()}
				</div>
			{/if}
			<TagsGrid slugs={release.genres ?? []} type="genres" />
		</div>
	</div>

	<div class="release-tracks">
		<TracksTable
			tracks={release.tracks.map((track) => ({
				...track,
				release,
				artist: release.artist
			}))}
			userProfile={data.profileData}
			releaseIsNotOutYet={new Date(release.release_date) > new Date()}
		/>
	</div>
</div>

<style>
	.release-page {
		max-width: 600px;
		display: grid;
		gap: 1rem;
	}
	.release-top {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}
	.release-left {
		display: contents;
	}
	.release-tracks {
		order: 1;
	}
	.release-info {
		order: 2;
		padding-top: 1rem;
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}
	@media (min-width: 900px) {
		.release-page {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
			gap: 1.5rem 3rem;
			max-width: none;
			align-items: start;
		}
		.release-top {
			grid-column: 1 / -1;
		}
		.release-left {
			display: flex;
			flex-direction: column;
			gap: 2rem;
		}
		.release-info {
			padding-top: 0;
			border-top: none;
		}
	}
	.release-header {
		display: flex;
		flex-direction: row;
		justify-content: space-between;
		gap: 1rem;
	}
	.upcoming-release-indicator {
		width: fit-content;
		color: black;
		background-color: var(--color-soli-yellow);
		padding: 0.2rem 0.4rem;
		border-radius: 4px;
		font-weight: 500;
	}
	h2 {
		margin: 0;
		line-height: 1;
	}
	.play-full-release-button {
		background-color: var(--color-accent);
		color: var(--color-background);
		width: 100%;
		border-radius: 4px;
		text-align: center;
		font-weight: 400;
		padding: 0.5rem 1rem;
	}
	.linked-artist-indicator {
		background-color: #4c77a9;
		color: var(--color-text);
		padding: 0.5rem 1rem;
		border-radius: 12px;
		font-size: 0.9rem;
		line-height: 1.2;
		font-weight: 500;
	}
</style>
