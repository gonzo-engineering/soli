// iOS never fires `beforeinstallprompt`: the only way to install a web app there is Share >
// Add to Home Screen, so all the app can do is say so. This decides whether to say it.

const DISMISSED_KEY = 'soli-ios-install-hint-dismissed';

export const shouldShowIosInstallHint = (): boolean => {
	const ua = navigator.userAgent;
	// iPadOS reports itself as a Mac, but a Mac has no touch screen
	const isIos =
		/iPad|iPhone|iPod/.test(ua) ||
		(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
	const installed =
		(navigator as Navigator & { standalone?: boolean }).standalone === true ||
		window.matchMedia('(display-mode: standalone)').matches;
	// The built-in browsers inside other apps (Instagram, Facebook...) have no Add to Home Screen
	const inAppBrowser = /FBAN|FBAV|Instagram|Line\/|Twitter|LinkedInApp/.test(ua);
	if (!isIos || installed || inAppBrowser) return false;

	try {
		return localStorage.getItem(DISMISSED_KEY) === null;
	} catch {
		return true;
	}
};

export const dismissIosInstallHint = () => {
	try {
		localStorage.setItem(DISMISSED_KEY, '1');
	} catch {
		/* private mode: it will show again next time, which is fine */
	}
};
