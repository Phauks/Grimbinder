import type { MessageKey } from '#lib/i18n/catalog.ts';

/** How the one thing a report is about is asked about before it is deleted. */
export const MESSAGE_WORDS = {
	message: {
		delete: 'reports.messageDelete',
		ask: 'reports.messageDeleteTitle'
	},
	channel: {
		delete: 'reports.channelDelete',
		ask: 'reports.channelDeleteTitle'
	},
	poll: {
		delete: 'reports.pollDelete',
		ask: 'reports.pollDeleteTitle'
	},
	recording: {
		delete: 'reports.recordingDelete',
		ask: 'reports.recordingDeleteTitle'
	},
	stream: {
		delete: 'stream.end',
		ask: 'reports.streamEndTitle'
	}
} as const satisfies Record<string, Record<string, MessageKey>>;
