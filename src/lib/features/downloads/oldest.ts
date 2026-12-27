/**
 * The oldest browsers and systems the app works on (Trevor, 2026-12-27: "show a list of what OS we
 * work for", "Denote minimum browser versions as well"). Raise a number here when the code comes to
 * need something newer; where each is from, checked against MDN's browser data that day:
 */
export const OLDEST = {
	/** `URL.parse` (Chrome 126, Safari 18) and `Set.union` (Firefox 127). */
	chrome: 126,
	firefox: 127,
	safari: 18,
	/** Locking what a call sends to someone's computer: `RTCRtpScriptTransform` (call-lock.ts). */
	chromeCalls: 141,
	/** The oldest that still gets new Chromes, so one that can call (Google's own list). */
	android: 10,
	/** Go, Rust and WebView2 all start there. */
	windows: 10,
	/** The call engine's Go 1.27; `minimumSystemVersion` in programs/app/tauri.macos.conf.json. */
	mac: 13,
	/** The .deb is built on Ubuntu 22.04: glibc 2.34 and WebKitGTK 4.1, which Debian has from 12. */
	ubuntu: '22.04',
	debian: 12
} as const;
