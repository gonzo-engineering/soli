<script lang="ts">
	import { untrack } from 'svelte';

	let {
		artworkUrl,
		isPaused,
		transitionName
	}: { artworkUrl: string; isPaused: boolean; transitionName?: string } = $props();

	// A CSS animation can only pause dead, so the rotation is driven from here: the record's speed
	// eases towards its target each frame, which gives it the slow wind-down (and a short run-up).
	const FULL_SPEED = 120; // degrees per second, one turn every 3s
	const WIND_DOWN_SECONDS = 0.45; // time for the speed to fall by roughly two thirds
	const RUN_UP_SECONDS = 0.25;
	const STOPPED_BELOW = 4; // degrees per second: too slow to see, so it stops there (about 1.5s in)

	let spinElement: SVGGElement | undefined;
	let angle = 0;
	// Only the starting state: after this the loop owns it
	let speed = untrack(() => (isPaused ? 0 : FULL_SPEED));
	let frame = 0;
	let lastTimestamp = 0;

	function tick(timestamp: number) {
		// Capped, so a backgrounded tab doesn't make the record lurch when it comes back
		const seconds = Math.min((timestamp - (lastTimestamp || timestamp)) / 1000, 0.05);
		lastTimestamp = timestamp;

		const target = isPaused ? 0 : FULL_SPEED;
		const easing = isPaused ? WIND_DOWN_SECONDS : RUN_UP_SECONDS;
		speed = target + (speed - target) * Math.exp(-seconds / easing);

		if (isPaused && speed < STOPPED_BELOW) {
			speed = 0;
			frame = 0;
			return;
		}

		angle = (angle + speed * seconds) % 360;
		if (spinElement) spinElement.style.transform = `rotate(${angle}deg)`;
		frame = requestAnimationFrame(tick);
	}

	// Starts the loop whenever the record needs to move; the loop ends itself once it has stopped
	$effect(() => {
		// Read so the effect re-runs when playback is paused or resumed
		void isPaused;
		if (!frame && (!isPaused || speed > 0)) {
			lastTimestamp = 0;
			frame = requestAnimationFrame(tick);
		}
	});

	$effect(() => () => cancelAnimationFrame(frame));
</script>

<div class="record-container" class:paused={isPaused} style:view-transition-name={transitionName}>
	<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
		<defs>
			<clipPath id="label-clip">
				<circle cx="50" cy="50" r="15" />
			</clipPath>
		</defs>

		<g class="spin" bind:this={spinElement}>
			<g class="wobble">
				<circle class="record" cx="50" cy="50" r="45" />

				<g class="grooves">
					{#each Array(28) as _, i}
						<circle
							cx="50"
							cy="50"
							r={18 + i}
							fill="none"
							stroke="rgba(255,255,255,0.035)"
							stroke-width="0.2"
						/>
					{/each}
				</g>

				<image
					href={artworkUrl}
					crossorigin="anonymous"
					x="35"
					y="35"
					width="30"
					height="30"
					preserveAspectRatio="xMidYMid slice"
					clip-path="url(#label-clip)"
				/>

				<circle class="label" cx="50" cy="50" r="15" fill="none" />
				<circle cx="50" cy="50" r="1" fill="#222222" />
			</g>
		</g>
	</svg>
</div>

<style>
	.spin {
		transform-origin: 50% 50%;
	}

	.wobble {
		transform-origin: 50% 50%;
		animation: wobble 1.8s ease-in-out infinite;
	}

	.record {
		fill: #131313;
	}

	.paused .wobble {
		animation-play-state: paused;
	}

	@keyframes wobble {
		0% {
			transform: rotate(0deg) translateX(0);
		}
		25% {
			transform: rotate(0deg) translateX(0.2px);
		}
		50% {
			transform: rotate(0deg) translateX(0);
		}
		75% {
			transform: rotate(0deg) translateX(-0.2px);
		}
		100% {
			transform: rotate(0deg) translateX(0);
		}
	}
	.record-container {
		position: relative;
		width: 100%;
	}

	.record-container::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: 50%;

		background: conic-gradient(
			transparent 20deg,
			rgba(255, 255, 255, 0.1) 40deg,
			rgba(255, 255, 255, 0.1) 50deg,
			transparent 60deg,
			transparent 200deg,
			rgba(255, 255, 255, 0.08) 220deg,
			rgba(255, 255, 255, 0.08) 240deg,
			transparent 250deg,
			transparent 340deg
		);

		mix-blend-mode: screen;
		pointer-events: none;

		mask: radial-gradient(circle at center, #000 65%, transparent 66%);
		-webkit-mask: radial-gradient(circle at center, #000 65%, transparent 66%);
	}
</style>
