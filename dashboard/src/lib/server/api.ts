import { API_BASE, DASHBOARD_BASE } from '#lib/config.js';
import { createApiClient } from '@soli/shared/api';

// Dashboard-side API client. The API's CORS check expects the dashboard's origin,
// so it is sent on every request. Failures throw an `ApiError`.
export const createApi = (fetch?: typeof globalThis.fetch) =>
	createApiClient({
		baseUrl: API_BASE,
		fetch,
		headers: { origin: DASHBOARD_BASE }
	});
