<script lang="ts">
	import { Icon } from '@soli/shared/components';

	const {
		label,
		index,
		count,
		disabled = false,
		onMove
	}: {
		// What is being moved, for screen readers: "Move <label> up"
		label: string;
		index: number;
		count: number;
		disabled?: boolean;
		onMove: (direction: -1 | 1) => void;
	} = $props();
</script>

<button
	type="button"
	class="default-button"
	aria-label={`Move ${label} up`}
	onclick={() => onMove(-1)}
	disabled={disabled || index === 0}
>
	<Icon key="caretUp" size={16} />
</button>
<button
	type="button"
	class="default-button"
	aria-label={`Move ${label} down`}
	onclick={() => onMove(1)}
	disabled={disabled || index === count - 1}
>
	<Icon key="caretDown" size={16} />
</button>
