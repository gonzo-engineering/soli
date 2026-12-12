import { supabase } from '$lib/server/supabase';
import { json, type RequestHandler } from '@sveltejs/kit';
import { TABLES } from '@soli/shared/config';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Held while numbers are being swapped, so two tracks never share a number part-way through
// (in case the table has a unique constraint on release + track number)
const PARKING_OFFSET = 100_000;

// Sets the order of a release's tracks: trackIds[0] becomes track 1, trackIds[1] track 2, and so
// on. It must list exactly the tracks that are on the release.
export const PUT: RequestHandler = async ({ params, request }) => {
	const releaseId = params.slug;
	const body = await request.json().catch(() => null);
	const trackIds: unknown = body?.trackIds;

	if (
		!releaseId ||
		!UUID.test(releaseId) ||
		!Array.isArray(trackIds) ||
		trackIds.length === 0 ||
		!trackIds.every((id) => typeof id === 'string' && UUID.test(id)) ||
		new Set(trackIds).size !== trackIds.length
	) {
		return json({ error: 'Invalid release or track list' }, { status: 400 });
	}

	const { data: current, error: readError } = await supabase
		.from(TABLES.releaseTracks)
		.select('track_id, track_number')
		.eq('release_id', releaseId);

	if (readError || !current) {
		console.error('Error reading release tracks:', readError);
		return json({ error: 'Failed to read the release tracks' }, { status: 500 });
	}

	const currentIds = new Set(current.map((row) => row.track_id));
	if (current.length !== trackIds.length || !trackIds.every((id) => currentIds.has(id))) {
		return json(
			{ error: 'The tracks on this release have changed. Refresh and try again.' },
			{ status: 409 }
		);
	}

	const setNumbers = async (numbers: { trackId: string; trackNumber: number }[]) => {
		const results = await Promise.all(
			numbers.map(({ trackId, trackNumber }) =>
				supabase
					.from(TABLES.releaseTracks)
					.update({ track_number: trackNumber })
					.eq('release_id', releaseId)
					.eq('track_id', trackId)
			)
		);
		return results.find((result) => result.error)?.error ?? null;
	};

	const originalNumbers = new Map(current.map((row) => [row.track_id, row.track_number]));

	// Only tracks whose number actually changes are touched
	const changes = trackIds
		.map((trackId, index) => ({ trackId: trackId as string, trackNumber: index + 1 }))
		.filter(({ trackId, trackNumber }) => originalNumbers.get(trackId) !== trackNumber);

	if (changes.length === 0) return json({ success: true });

	const failure =
		(await setNumbers(
			changes.map(({ trackId }, i) => ({ trackId, trackNumber: PARKING_OFFSET + i }))
		)) ?? (await setNumbers(changes));

	if (failure) {
		console.error('Error reordering release tracks:', failure);
		// Best effort: put every moved track back where it was
		const restore = changes.map(({ trackId }) => ({
			trackId,
			trackNumber: originalNumbers.get(trackId) as number
		}));
		await setNumbers(restore.map((r, i) => ({ ...r, trackNumber: PARKING_OFFSET + i })));
		await setNumbers(restore);
		return json({ error: 'Failed to reorder the tracks' }, { status: 500 });
	}

	return json({ success: true });
};
