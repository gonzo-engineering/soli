import type { Artist, LabelHydrated } from '@soli/shared/types';

export const dashboardState: {
	activeArtist: Artist | null;
	activeLabel: LabelHydrated | null;
	activeSection: DashboardSectionId;
	// Set when Stripe has just sent an artist back from setting up payouts
	stripeNotice: 'return' | 'refresh' | null;
} = $state({
	activeArtist: null,
	activeLabel: null,
	activeSection: 'music',
	stripeNotice: null
});

export type DashboardSectionId = 'profile' | 'music' | 'stats' | 'payouts' | 'artists';
