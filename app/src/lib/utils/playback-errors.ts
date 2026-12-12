// Turns a failure to play an encrypted track into something a listener can act on.
// `details` is hls.js's ErrorDetails string; `responseCode` is the HTTP status, when there was one.

export type PlaybackFailure = { details?: string; responseCode?: number };

export const playbackErrorMessage = ({ details, responseCode }: PlaybackFailure): string => {
	if (details === 'keyLoadError' || details === 'keyLoadTimeOut') {
		// The API refuses keys without a live play session for this track and listener
		if (responseCode === 401 || responseCode === 403) {
			return 'This listening session has expired. Press play to start the track again.';
		}
		if (responseCode === 404) return 'This track can’t be played right now.';
		return 'Couldn’t get permission to play this track. Check your connection and try again.';
	}
	if (details && /^(manifest|level|frag|audioTrack)/.test(details)) {
		return 'Couldn’t load this track. Check your connection and try again.';
	}
	return 'Something went wrong playing this track. Please try again.';
};
