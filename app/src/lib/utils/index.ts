import { PUBLIC_GATEWAY_URL } from '$env/static/public';
import type { IconKey } from '@soli/shared/types';
import { makeImageLink as makeGatewayImageLink, type ImageWidth } from '@soli/shared/utils';

export const prettifyBalance = (tokensBalance: number) => {
	return tokensBalance.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
};

export const prettifyPennies = (pence: number) => {
	const pounds = Math.floor(pence / 100);
	const pennies = pence % 100;
	return `£${pounds}.${pennies < 10 ? '0' : ''}${pennies}`;
};

export const makeImageLink = (cid: string, width: ImageWidth) =>
	makeGatewayImageLink(PUBLIC_GATEWAY_URL, cid, width);

export const decideIconKeyFromLink = (link: string): IconKey => {
	if (link.includes('bandcamp.com')) return 'bandcamp';
	if (link.includes('instagram.com')) return 'instagram';
	if (link.includes('tiktok.com')) return 'tikTok';
	if (link.includes('youtube.com')) return 'youTube';
	if (link.includes('facebook.com')) return 'facebook';
	if (link.includes('linktr.ee')) return 'linktree';
	return 'link';
};
