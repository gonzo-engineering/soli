<script lang="ts">
	import { ButtonWrapper, Icon } from '@soli/shared/components';

	let {
		paused,
		currentTime,
		duration,
		canGoPrevious,
		canGoNext,
		onTogglePlay,
		onPrevious,
		onNext,
		onSeek,
		variant = 'full',
		chargeMarkerSeconds = null
	}: {
		paused: boolean;
		currentTime: number;
		duration: number;
		canGoPrevious: boolean;
		canGoNext: boolean;
		onTogglePlay: () => void;
		onPrevious: () => void;
		onNext: () => void;
		onSeek: (seconds: number) => void;
		variant?: 'full' | 'compact';
		// Where on the track the listener gets charged, if they carry on listening. null: nowhere.
		chargeMarkerSeconds?: number | null;
	} = $props();

	// While the listener drags the handle, the bar follows their finger but the audio only jumps
	// when they let go. Seeking on every pixel would ask the stream for a new chunk each time.
	let scrubTime: number | null = $state(null);

	const hasDuration = $derived(Number.isFinite(duration) && duration > 0);
	const markerFraction = $derived(
		hasDuration && chargeMarkerSeconds !== null && chargeMarkerSeconds < duration
			? chargeMarkerSeconds / duration
			: null
	);
	const shownTime = $derived(scrubTime ?? currentTime);
	const percent = $derived(hasDuration ? Math.min(100, (shownTime / duration) * 100) : 0);

	const formatTime = (seconds: number) => {
		const whole = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
		return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
	};

	const preview = (event: Event) => {
		scrubTime = Number((event.currentTarget as HTMLInputElement).value);
	};
	const commit = (event: Event) => {
		onSeek(Number((event.currentTarget as HTMLInputElement).value));
		scrubTime = null;
	};
	const cancel = () => (scrubTime = null);
</script>

<div class="player-controls" class:compact={variant === 'compact'}>
	<div class="buttons">
		{#if variant === 'compact'}
			<!-- no skip buttons here -->
		{:else if canGoPrevious}
			<ButtonWrapper label="Previous track" onClickFunction={onPrevious}>
				<Icon key="skipPrevious" size={28} />
			</ButtonWrapper>
		{:else}
			<span class="unavailable" aria-hidden="true"><Icon key="skipPrevious" size={28} /></span>
		{/if}
		<ButtonWrapper label={paused ? 'Play' : 'Pause'} onClickFunction={onTogglePlay}>
			<Icon key={paused ? 'play' : 'pause'} size={variant === 'compact' ? 36 : 44} />
		</ButtonWrapper>
		{#if variant === 'compact'}
			<!-- no skip buttons here -->
		{:else if canGoNext}
			<ButtonWrapper label="Next track" onClickFunction={onNext}>
				<Icon key="skipNext" size={28} />
			</ButtonWrapper>
		{:else}
			<span class="unavailable" aria-hidden="true"><Icon key="skipNext" size={28} /></span>
		{/if}
	</div>

	{#if variant === 'full'}
		<div class="progress">
			<span class="time">{formatTime(shownTime)}</span>
			<div class="scrubber-wrap">
				<input
					class="scrubber"
					type="range"
					min="0"
					max={hasDuration ? duration : 0}
					step="any"
					value={shownTime}
					disabled={!hasDuration}
					aria-label="Seek"
					aria-valuetext="{formatTime(shownTime)} of {formatTime(duration)}"
					style:--progress="{percent}%"
					oninput={preview}
					onchange={commit}
					onblur={cancel}
					onpointercancel={cancel}
				/>
				{#if markerFraction !== null}
					<span
						class="charge-tick"
						aria-hidden="true"
						style:left="calc(8px + (100% - 16px) * {markerFraction})"
					></span>
				{/if}
			</div>
			<span class="time">{formatTime(duration)}</span>
		</div>
	{/if}
</div>

<style>
	.player-controls {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.5rem;
		width: 100%;
		max-width: 28rem;
	}
	.player-controls.compact {
		width: auto;
	}
	.buttons {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 1.5rem;
	}
	.unavailable {
		display: flex;
		opacity: 0.3;
	}
	.progress {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		width: 100%;
	}
	.time {
		min-width: 2.5rem;
		font-size: 0.8rem;
		font-variant-numeric: tabular-nums;
	}

	/* Drawn by hand so the bar looks the same on every platform. The input is tall so the whole
	   strip is easy to grab with a thumb. */
	.scrubber-wrap {
		position: relative;
		display: flex;
		align-items: center;
		flex: 1;
		min-width: 0;
	}
	/* A small tick where the listener gets charged */
	.charge-tick {
		position: absolute;
		top: 50%;
		width: 2px;
		height: 12px;
		transform: translate(-50%, -50%);
		border-radius: 1px;
		background: var(--color-text);
		opacity: 0.7;
		pointer-events: none;
	}
	.scrubber {
		--track-empty: color-mix(in srgb, var(--color-text) 25%, transparent);
		-webkit-appearance: none;
		appearance: none;
		width: 100%;
		height: 1.75rem;
		margin: 0;
		background: transparent;
		cursor: pointer;
	}
	.scrubber:disabled {
		cursor: default;
		opacity: 0.5;
	}
	.scrubber::-webkit-slider-runnable-track {
		height: 4px;
		border-radius: 2px;
		background: linear-gradient(
			to right,
			var(--color-text) var(--progress),
			var(--track-empty) var(--progress)
		);
	}
	.scrubber::-moz-range-track {
		height: 4px;
		border-radius: 2px;
		background: linear-gradient(
			to right,
			var(--color-text) var(--progress),
			var(--track-empty) var(--progress)
		);
	}
	.scrubber::-webkit-slider-thumb {
		-webkit-appearance: none;
		width: 16px;
		height: 16px;
		margin-top: -6px;
		border: none;
		border-radius: 50%;
		background: var(--color-text);
	}
	.scrubber::-moz-range-thumb {
		width: 16px;
		height: 16px;
		border: none;
		border-radius: 50%;
		background: var(--color-text);
	}
	.scrubber:focus-visible {
		outline: 2px solid var(--color-text);
		outline-offset: 2px;
	}
</style>
