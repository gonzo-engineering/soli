export interface Listener {
	id: string;
	first_name: string;
	tokens_balance: number;
	pay_per_stream: number;
}

export interface Artist {
	id: string;
	name: string;
	bio?: string;
	website_url?: string;
	links?: string[];
	image_ipfs_cid?: string;
	label_id?: string;
}

export interface Track {
	id: string;
	artist_id: string;
	title: string;
	ipfs_cid?: string;
	duration_seconds: number;
	// International Standard Recording Code, stored without hyphens (e.g. GBABC2400123)
	isrc?: string;
}

export interface Release {
	id: string;
	artist_id: string;
	title: string;
	release_type: 'album' | 'ep' | 'single';
	artwork_ipfs_cid: string;
	release_date: string;
	tags: string[];
	genres: string[];
}

export interface Mixtape {
	id: string;
	user_id: string;
	name: string;
	description: string | null;
}

export interface SearchResult {
	type: 'artist' | 'release' | 'track';
	id: string;
	name: string;
	image_cid?: string;
}

export interface Collection {
	id: string;
	user_id: string;
	name: string;
	description?: string;
}

export interface StreamLog {
	id: string;
	streamed_at: string;
	user_id: string;
	track_id: string;
	artist_id: string;
	tokens_used: number;
}

export interface Label {
	id: string;
	created_at: string;
	name: string;
	description?: string;
	image_cid?: string;
	website_url?: string;
	links?: string[];
}
