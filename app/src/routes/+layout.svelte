<script>
	import '@soli/shared/styles/reset.css';
	import '@soli/shared/styles/global.css';

	import { page } from '$app/state';
	import { invalidate, afterNavigate } from '$app/navigation';
	import { onMount } from 'svelte';
	import Header from '#lib/components/layout/Header.svelte';
	import Footer from '#lib/components/layout/Footer.svelte';
	import BurgerMenu from '#lib/components/layout/BurgerMenu.svelte';
	import { INDEXABLE_PATH_ROOTS } from '#lib/global/config.js';
	import SearchMenu from '#lib/components/search/SearchMenu.svelte';
	import StickyNav from '#lib/components/layout/StickyNav.svelte';

	let { children, data } = $props();

	let { supabase, session } = $derived(data);
	let userIsLoggedIn = $derived(session ? true : false);
	let pagePath = $derived(page.url.pathname);

	let menuIsOpen = $state(false);
	let searchIsOpen = $state(false);
	let scrollEl = $state();

	onMount(() => {
		const { data } = supabase.auth.onAuthStateChange((_, newSession) => {
			if (newSession?.expires_at !== session?.expires_at) {
				invalidate('supabase:auth');
			}
		});
		return () => data.subscription.unsubscribe();
	});

	// The window no longer scrolls, so reset the scroll container on navigation
	afterNavigate(({ type }) => {
		if (type !== 'popstate') scrollEl?.scrollTo(0, 0);
	});

	// Reset search when page changes
	$effect(() => {
		if (page.url) {
			searchIsOpen = false;
		}
	});
</script>

<svelte:head>
	<meta name="theme-color" content="#222222" media="(prefers-color-scheme: dark)" />
	<meta name="theme-color" content="#f0f0f0" media="(prefers-color-scheme: light)" />
	{#key pagePath}
		{#if INDEXABLE_PATH_ROOTS.some((path) => pagePath.startsWith(path)) || pagePath === '/'}
			<script
				data-goatcounter="https://soli.goatcounter.com/count"
				async
				src="//gc.zgo.at/count.js"
			></script>
		{:else}
			<meta name="robots" content="noindex" />
		{/if}
	{/key}
</svelte:head>

<div class="app">
	<div class="content">
		<div class="scroll" bind:this={scrollEl}>
			<Header bind:menuIsOpen {userIsLoggedIn} />
			<main>
				{@render children()}
			</main>
			<Footer />
		</div>

		{#if menuIsOpen || searchIsOpen}
			<div class="menu">
				<Header bind:menuIsOpen {userIsLoggedIn} />
				{#if menuIsOpen}
					<BurgerMenu bind:menuIsOpen {session} />
				{:else if searchIsOpen}
					<SearchMenu bind:searchIsOpen />
				{/if}
			</div>
		{/if}
	</div>

	{#if data.session?.user.id && data.profileData}
		<StickyNav
			bind:searchIsOpen
			userId={data.session?.user.id}
			userProfileData={data.profileData}
			userLikedTracks={data.likedTracks}
			userLinkedArtists={data.linkedArtists}
		/>
	{/if}
</div>

<style>
	.app {
		height: 100dvh;
		display: flex;
		flex-direction: column;
	}
	.content {
		position: relative;
		flex: 1;
		min-height: 0;
	}
	.scroll {
		height: 100%;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
	}
	main {
		flex: 1;
		margin: 2rem 1rem;
	}
	.menu {
		position: absolute;
		inset: 0;
		overflow-y: auto;
		background-color: var(--color-background);
		z-index: 10;
	}
</style>
