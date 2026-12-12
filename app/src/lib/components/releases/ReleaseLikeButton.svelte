<script lang="ts">
	import { toggleLikedRelease } from '#lib/remote-functions/user.remote.js';
	import type { ReleaseHydrated } from '@soli/shared/types';
	import { Icon } from '@soli/shared/components';

	let {
		releaseId,
		likedReleases
	}: {
		releaseId: string;
		likedReleases: ReleaseHydrated[];
	} = $props();

	const isLiked = $derived(likedReleases.some((release) => release.id === releaseId));
</script>

<form {...toggleLikedRelease}>
	<input {...toggleLikedRelease.fields.releaseId.as('hidden', releaseId)} />
	<input {...toggleLikedRelease.fields.addOrRemove.as('hidden', isLiked ? 'remove' : 'add')} />
	<button
		type="submit"
		aria-pressed={isLiked}
		aria-label={isLiked ? 'Remove from my collection' : 'Add to my collection'}
	>
		<Icon key="heart" size={50} strokeMode={!isLiked} />
	</button>
</form>

<style>
	form {
		display: flex;
	}
	button {
		background: none;
		border: none;
		cursor: pointer;
		display: flex;
		color: var(--color-accent);
	}
	button:hover {
		opacity: 0.8;
	}
</style>
