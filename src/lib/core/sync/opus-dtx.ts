/**
 * Opus DTX on a call's voices (Trevor, 2026-12-18: "I wanna reduce that"): a silent
 * microphone sends next to nothing instead of a steady stream of silence, and most people in
 * a game are silent most of the time. RFC 7587 section 6.1: `usedtx=1` in a description's Opus
 * `fmtp` asks the other side to send with DTX, so a phone adds it to the descriptions the SFU
 * sends it, which its own encoder then follows.
 */
export function withOpusDtx(sdp: string): string {
	const types = [...sdp.matchAll(/^a=rtpmap:(\d+) opus\/48000\/2\r?$/gim)].map((m) => m[1]);
	if (!types.length) return sdp;
	return sdp.replace(/^a=fmtp:(\d+) ([^\r\n]*)$/gm, (line, type: string, params: string) =>
		types.includes(type) && !/(^|;)\s*usedtx=/.test(params) ? `${line};usedtx=1` : line
	);
}
