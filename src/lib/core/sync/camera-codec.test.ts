import { describe, expect, it } from 'vitest';
import { cameraCodecs } from './camera-codec.ts';

// As Chromium 158 lists them, shortened.
const chromium = [
	{ mimeType: 'video/VP8' },
	{ mimeType: 'video/rtx' },
	{ mimeType: 'video/VP9', sdpFmtpLine: 'profile-id=0' },
	{ mimeType: 'video/VP9', sdpFmtpLine: 'profile-id=2' },
	{ mimeType: 'video/H264', sdpFmtpLine: 'profile-level-id=42001f;packetization-mode=1' },
	{ mimeType: 'video/AV1', sdpFmtpLine: 'level-idx=5;profile=0;tier=0' },
	{ mimeType: 'video/red' },
	{ mimeType: 'video/ulpfec' }
];

describe('the one video format of calls', () => {
	it('is VP9 profile 0, with loss repair beside it', () => {
		expect(cameraCodecs(chromium)).toEqual([
			{ mimeType: 'video/VP9', sdpFmtpLine: 'profile-id=0' },
			{ mimeType: 'video/rtx' },
			{ mimeType: 'video/red' },
			{ mimeType: 'video/ulpfec' }
		]);
	});

	it('takes a VP9 that names no profile (Firefox) as profile 0', () => {
		const firefox = [{ mimeType: 'video/VP9', sdpFmtpLine: 'max-fs=12288;max-fr=60' }];
		expect(cameraCodecs(firefox)).toEqual(firefox);
	});

	it('is nothing at all without VP9, not loss repair alone', () => {
		expect(cameraCodecs(chromium.filter((c) => c.mimeType !== 'video/VP9'))).toEqual([]);
		expect(cameraCodecs([{ mimeType: 'video/VP9', sdpFmtpLine: 'profile-id=2' }])).toEqual([]);
	});
});
