import { PUBLIC_GATEWAY_URL } from '$env/static/public';
import { makeImageLink as makeGatewayImageLink, type ImageWidth } from '@soli/shared/utils';

export const makeImageLink = (cid: string, width: ImageWidth) =>
	makeGatewayImageLink(PUBLIC_GATEWAY_URL, cid, width);

export const genres = [
	'Ambient',
	'Blues',
	'Classical',
	'Country',
	'Dancehall',
	'Disco',
	'Drum & Bass',
	'Dub',
	'Electronic',
	'Folk',
	'Funk',
	'Gospel',
	'Grime',
	'Hip Hop',
	'House',
	'Indie',
	'Jazz',
	'Latin',
	'Metal',
	'New Age',
	'Opera',
	'Pop',
	'Punk',
	'R&B',
	'Reggae',
	'Rock',
	'Ska',
	'Soul',
	'Spoken Word',
	'Techno',
	'Trance',
	'World'
];

// A copy of `items` with the item at `index` moved one place up (-1) or down (1). Returns the
// same array if it can't move that way.
export const moveItem = <T>(items: readonly T[], index: number, direction: -1 | 1): T[] => {
	const target = index + direction;
	if (index < 0 || index >= items.length || target < 0 || target >= items.length) {
		return items as T[];
	}
	const next = [...items];
	[next[index], next[target]] = [next[target], next[index]];
	return next;
};
