<script lang="ts">
	import { getLikedTrackIds, toggleLikedTrack } from '$lib/remote-functions/user.remote';
	import { Icon } from '@soli/shared/components';

	let { trackID }: { trackID: string } = $props();

	// Prevents duplicate form IDs for kindred TrackLikeButton components on the same page
	const trackRandomKey = Math.random().toString(36).substring(2, 15);
	const likeForm = toggleLikedTrack.for(trackRandomKey);

	// Every button shares this one query, so the list is fetched once however many hearts are on screen
	const likedIds = getLikedTrackIds();
	const isLiked = $derived((await likedIds).includes(trackID));
</script>

<form
	{...likeForm.enhance(async (form) => {
		const wasLiked = isLiked;

		try {
			// The heart flips straight away. When the response arrives SvelteKit swaps in the
			// server's own list; if the request fails, the override is dropped and the heart flips back.
			await form
				.submit()
				.updates(
					likedIds.withOverride((ids) =>
						wasLiked ? ids.filter((id) => id !== trackID) : [...ids, trackID]
					)
				);
		} catch (error) {
			// Caught here so a failed like doesn't replace the whole page with SvelteKit's error page
			console.error('Could not update liked track', error);
		}
	})}
>
	<input {...likeForm.fields.trackId.as('hidden', trackID)} />
	<input {...likeForm.fields.addOrRemove.as('hidden', isLiked ? 'remove' : 'add')} />
	<button type="submit">
		<Icon key="heart" strokeMode={!isLiked} />
	</button>
</form>

<style>
	form {
		text-align: right;
	}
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
