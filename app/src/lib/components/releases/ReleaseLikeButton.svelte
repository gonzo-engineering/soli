<script lang="ts">
	import { getLikedReleaseIds, toggleLikedRelease } from '$lib/remote-functions/user.remote';
	import { Icon } from '@soli/shared/components';

	let { releaseId }: { releaseId: string } = $props();

	const likedIds = getLikedReleaseIds();
	const isLiked = $derived((await likedIds).includes(releaseId));
</script>

<form
	{...toggleLikedRelease.enhance(async (form) => {
		const wasLiked = isLiked;

		try {
			// The heart flips straight away. SvelteKit swaps in the server's list when the response
			// arrives, or drops the override (flipping it back) if the request fails.
			await form
				.submit()
				.updates(
					likedIds.withOverride((ids) =>
						wasLiked ? ids.filter((id) => id !== releaseId) : [...ids, releaseId]
					)
				);
		} catch (error) {
			// Caught here so a failed like doesn't replace the whole page with SvelteKit's error page
			console.error('Could not update collection', error);
		}
	})}
>
	<input {...toggleLikedRelease.fields.releaseId.as('hidden', releaseId)} />
	<input {...toggleLikedRelease.fields.addOrRemove.as('hidden', isLiked ? 'remove' : 'add')} />
	<button
		type="submit"
		aria-pressed={isLiked}
		aria-label={isLiked ? 'Remove from my collection' : 'Add to my collection'}
	>
		<Icon key="heart" size={50} filled={isLiked} outlined />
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
