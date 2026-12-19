import { SupabaseClient, Session } from '@supabase/supabase-js';
import type { AuthUser } from '@soli/shared/auth';

declare global {
	namespace App {
		interface Locals {
			supabase: SupabaseClient<Database>;
			safeGetSession: () => Promise<{ session: Session | null; user: AuthUser | null }>;
			session: Session | null;
			user: AuthUser | null;
		}
		interface PageData {
			session: Session | null;
			user: AuthUser | null;
		}
		// interface Error {}
		// interface Platform {}
	}
}
