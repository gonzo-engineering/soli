<script lang="ts">
	import { icons, CIRCLE_PATH, CIRCLE_VIEWBOX } from './icon-paths';

	export type IconKey = keyof typeof icons;

	let {
		key,
		size = 22,
		color = 'currentColor',
		filled = true,
		outlined = false,
		circled = false,
		rotation = 0
	}: {
		key: IconKey;
		size?: string | number;
		color?: string;
		filled?: boolean;
		outlined?: boolean;
		circled?: boolean;
		rotation?: number;
	} = $props();

	const iconData = $derived(icons[key]);
	const drawOutline = $derived(outlined || !filled);
	const viewBox = $derived(circled ? CIRCLE_VIEWBOX : iconData.viewBox);
	const paths = $derived(circled ? [[CIRCLE_PATH, ...iconData.ds].join(' ')] : iconData.ds);
</script>

<svg
	xmlns="http://www.w3.org/2000/svg"
	height={size}
	width={size}
	{viewBox}
	style={`display: inline-block; overflow: visible; transform: rotate(${rotation}deg);`}
	aria-label={key}
	role="img"
>
	{#each paths as d}
		<path
			{d}
			fill-rule={circled ? 'evenodd' : 'nonzero'}
			stroke-linecap="round"
			stroke-linejoin="round"
			fill={filled ? color : 'none'}
			stroke={drawOutline ? color : 'none'}
			stroke-width={3}
		/>
	{/each}
</svg>
