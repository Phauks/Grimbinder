import { describe, expect, it } from 'vitest';
import { summarizeVideoCodecStats } from './room-voice-codec-metrics.ts';

describe('video codec stats', () => {
	it('attributes inbound and outbound video traffic to negotiated codecs', () => {
		expect(
			summarizeVideoCodecStats([
				{ id: 'codec-vp9', type: 'codec', mimeType: 'video/VP9' },
				{ id: 'codec-opus', type: 'codec', mimeType: 'audio/opus' },
				{
					id: 'in-1',
					type: 'inbound-rtp',
					kind: 'video',
					codecId: 'codec-vp9',
					bytesReceived: 1200,
					framesDecoded: 60,
					framesDropped: 2
				},
				{
					id: 'out-1',
					type: 'outbound-rtp',
					mediaType: 'video',
					codecId: 'codec-vp9',
					bytesSent: 900,
					framesEncoded: 55,
					totalEncodeTime: 0.4
				},
				{
					id: 'audio',
					type: 'outbound-rtp',
					kind: 'audio',
					codecId: 'codec-opus',
					bytesSent: 9999
				}
			])
		).toEqual([
			{
				codec: 'video/vp9',
				inboundBytes: 1200,
				outboundBytes: 900,
				framesDecoded: 60,
				framesDropped: 2,
				framesEncoded: 55,
				totalEncodeTimeSeconds: 0.4
			}
		]);
	});

	it('keeps accounting visible when the browser omits codecId', () => {
		expect(
			summarizeVideoCodecStats([
				{ id: 'in-1', type: 'inbound-rtp', kind: 'video', bytesReceived: 500 }
			])
		).toMatchObject([{ codec: 'video/unknown', inboundBytes: 500 }]);
	});

	it('ignores non-video and malformed counters', () => {
		expect(
			summarizeVideoCodecStats([
				{ id: 'codec', type: 'codec', mimeType: 'video/VP8' },
				{ id: 'in', type: 'inbound-rtp', kind: 'video', codecId: 'codec', bytesReceived: NaN }
			])
		).toMatchObject([{ codec: 'video/vp8', inboundBytes: 0 }]);
		expect(summarizeVideoCodecStats([])).toEqual([]);
	});
});
