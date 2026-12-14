import { API_BASE } from '$lib/config';
import { getApiAccessToken } from '$lib/remote-functions/login.remote';

// Sends a JSON request to the API as the signed-in artist. Throws with the API's own message, or
// `fallback` if it didn't give one.
export const apiRequest = async <T>(
	path: string,
	method: string,
	body: unknown,
	fallback: string
): Promise<T> => {
	const accessToken = await getApiAccessToken();
	if (!accessToken) throw new Error('You are signed out. Sign in again and retry.');

	const response = await fetch(`${API_BASE}${path}`, {
		method,
		headers: {
			'Content-Type': 'application/json',
			Authorization: `Bearer ${accessToken}`
		},
		body: JSON.stringify(body)
	});
	const data = await response.json().catch(() => ({}));
	if (!response.ok) throw new Error(data.error ?? fallback);
	return data as T;
};
