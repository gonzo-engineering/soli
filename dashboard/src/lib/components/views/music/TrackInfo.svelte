<script lang="ts">
	import { ButtonWrapper, Icon, PopupWrapper } from '@soli/shared/components';
	import type { Track } from '@soli/shared/types';
	import { formatIsrc, prettifyDuration } from '@soli/shared/utils';

	import { deleteTrack } from '#lib/remote-functions/music.remote.js';

	const {
		song,
		onEditTrack,
		onTrackDeleted
	}: { song: Track; onEditTrack: () => void; onTrackDeleted: () => void } = $props();

	let popupMenuOpen = $state(false);
</script>

<div class="song-wrapper">
	<div class="song-details-wrapper">
		<div class="song-title">
			<div>{song.title}</div>
			<small class="isrc" class:missing={!song.isrc}>
				{song.isrc ? `ISRC ${formatIsrc(song.isrc)}` : 'No ISRC'}
			</small>
		</div>
		<div>
			<small>{prettifyDuration(song.duration_seconds)}</small>
		</div>
	</div>
	<ButtonWrapper label="Options" onClickFunction={() => (popupMenuOpen = !popupMenuOpen)}>
		<Icon key="threeDots" size={24} />
	</ButtonWrapper>
</div>

{#if popupMenuOpen}
	<PopupWrapper bind:popupMenuOpen>
		<div>{song.title}</div>
		<ButtonWrapper
			label="Edit track"
			onClickFunction={() => {
				popupMenuOpen = false;
				onEditTrack();
			}}
		>
			<div class="menu-option">Edit track</div>
		</ButtonWrapper>
		<ButtonWrapper
			label="Delete track"
			onClickFunction={async () => {
				popupMenuOpen = false;
				await deleteTrack(song.id);
				onTrackDeleted();
			}}
		>
			<div class="delete">Delete track <Icon key="bin" size={24} /></div>
		</ButtonWrapper>
	</PopupWrapper>
{/if}

<style>
	.song-wrapper {
		display: flex;
		flex-direction: row;
		justify-content: space-between;
		gap: 0.5rem;
	}
	.song-details-wrapper {
		display: flex;
		justify-content: space-between;
		align-items: center;
		width: 100%;
	}
	small {
		font-weight: 500;
		font-size: 50%;
	}
	.song-title {
		display: flex;
		flex-direction: column;
	}
	.isrc {
		font-family: monospace;
		font-weight: 400;
	}
	.isrc.missing {
		opacity: 0.6;
		font-style: italic;
	}
	.menu-option {
		padding: 0.5rem 0;
	}
	.delete {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
</style>
