<script lang="ts">
	import { icons } from './icon-paths';

	export type IconKey = keyof typeof icons;

	let {
		key,
		size = 22,
		color = 'currentColor',
		filled = true,
		outlined = false,
		rotation = 0
	}: {
		key: IconKey;
		size?: string | number;
		color?: string;
		filled?: boolean;
		outlined?: boolean;
		rotation?: number;
	} = $props();

	const iconData = $derived(icons[key]);
	const drawOutline = $derived(outlined || !filled);
</script>

<svg
	xmlns="http://www.w3.org/2000/svg"
	height={size}
	width={size}
	viewBox={iconData.viewBox}
	style={`display: inline-block; overflow: visible; transform: rotate(${rotation}deg);`}
	aria-label={key}
	role="img"
>
	{#each iconData.ds as d}
		<path
			{d}
			stroke-linecap="round"
			stroke-linejoin="round"
			fill={filled ? color : 'none'}
			stroke={drawOutline ? color : 'none'}
			stroke-width={3}
		/>
	{/each}
</svg>
