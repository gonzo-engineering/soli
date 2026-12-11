import type { ReleaseHydrated } from '@soli/shared/types';

export const uniqueGenres = (releases: ReleaseHydrated[]) =>
	Array.from(new Set(releases.flatMap((release) => release.genres ?? [])));
