<script lang="ts">
	import { ButtonWrapper, Icon } from '@soli/shared/components';
	import Logo from './Logo.svelte';
	import { onMount } from 'svelte';
	import { dismissIosInstallHint, shouldShowIosInstallHint } from '$lib/utils/ios-install-hint';

	let {
		userIsLoggedIn,
		menuIsOpen = $bindable()
	}: {
		userIsLoggedIn: boolean;
		menuIsOpen: boolean;
	} = $props();

	let showPWAInstallPrompt = $state(false);
	let installPromptEvent: any | null = $state(null);
	// iOS has no install prompt to trigger, so this only tells the listener how to do it themselves
	let showIosInstallHint = $state(false);

	const handleDismissIosHint = () => {
		showIosInstallHint = false;
		dismissIosInstallHint();
	};

	const handleInstallClick = () => {
		if (installPromptEvent) {
			installPromptEvent.prompt();
			installPromptEvent.userChoice.then(() => {
				installPromptEvent = null;
				showPWAInstallPrompt = false;
			});
		}
	};

	onMount(() => {
		showIosInstallHint = shouldShowIosInstallHint();
		window.addEventListener('beforeinstallprompt', (e) => {
			e.preventDefault();
			installPromptEvent = e;
			showPWAInstallPrompt = true;
		});
	});
</script>

{#if !userIsLoggedIn}
	<div class="closed-beta-message">
		Soli is in closed beta.
		<a href="/about">Learn more about what it's trying to achieve</a>
		and if you'd like to join,
		<a href="/contact">get in touch</a>
	</div>
{/if}

{#if showPWAInstallPrompt && userIsLoggedIn}
	<div class="install-prompt">
		Soli is available as a Progressive Web App! <ButtonWrapper
			label="Install Soli"
			onClickFunction={handleInstallClick}
		>
			<span class="install-button">Install</span>
		</ButtonWrapper> to your home screen for a better experience
	</div>
{/if}

{#if showIosInstallHint && userIsLoggedIn}
	<div class="install-prompt">
		Install Soli: tap the Share button, then “Add to Home Screen”
		<ButtonWrapper label="Dismiss" onClickFunction={handleDismissIosHint}>
			<Icon key="cross" size={16} filled={false} />
		</ButtonWrapper>
	</div>
{/if}

<header>
	<div style="width: 30px;"></div>
	<a href="/">
		<Logo />
	</a>
	<ButtonWrapper
		label={menuIsOpen ? 'Close menu' : 'Open menu'}
		onClickFunction={() => (menuIsOpen = !menuIsOpen)}
	>
		{#if menuIsOpen}
			<Icon key="cross" size={30} filled={false} />
		{:else}
			<Icon key="menu" size={30} filled={false} />
		{/if}
	</ButtonWrapper>
</header>

<style>
	.closed-beta-message,
	.install-prompt {
		background-color: #edca4f;
		color: black;
		text-align: center;
		padding: 0.5rem 1rem;
		font-size: 0.875rem;
	}
	.install-prompt :global(.button-wrapper) {
		display: inline-flex;
		vertical-align: middle;
		margin-inline: 0.15em;
	}
	.closed-beta-message a {
		color: black;
		font-weight: bold;
		text-decoration: underline;
	}
	.install-button {
		background-color: black;
		color: white;
		padding: 0.25rem 0.75rem;
		border-radius: 4px;
		font-size: 0.875rem;
	}
	header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin: 1rem;
		max-height: 60px;
		a {
			text-decoration: none;
			color: inherit;
		}
	}
</style>
