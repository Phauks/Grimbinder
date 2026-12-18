import { describe, expect, it } from 'vitest';
import { withOpusDtx } from './opus-dtx.ts';

const sdp = [
	'v=0',
	'm=audio 9 UDP/TLS/RTP/SAVPF 111 63',
	'a=rtpmap:111 opus/48000/2',
	'a=fmtp:111 minptime=10;useinbandfec=1',
	'a=rtpmap:63 red/48000/2',
	'a=fmtp:63 111/111',
	'm=video 9 UDP/TLS/RTP/SAVPF 96',
	'a=rtpmap:96 VP8/90000',
	''
].join('\r\n');

// RFC 7587 section 6.1: usedtx in an Opus fmtp line.
describe('withOpusDtx', () => {
	it('asks for DTX on Opus only', () => {
		const out = withOpusDtx(sdp);
		expect(out).toContain('a=fmtp:111 minptime=10;useinbandfec=1;usedtx=1\r\n');
		expect(out).toContain('a=fmtp:63 111/111\r\n');
	});

	it('leaves a description that already says, or has no Opus, as it is', () => {
		const said = sdp.replace('useinbandfec=1', 'useinbandfec=1;usedtx=0');
		expect(withOpusDtx(said)).toBe(said);
		expect(withOpusDtx('v=0\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\n')).toBe(
			'v=0\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\n'
		);
	});
});
