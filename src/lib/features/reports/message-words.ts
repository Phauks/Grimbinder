import type { MessageKey } from '#lib/i18n/catalog.ts';
import type { ReportedThing } from './reports-protocol.ts';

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
	post: {
		delete: 'reports.postDelete',
		ask: 'reports.postDeleteTitle'
	},
	recording: {
		delete: 'reports.recordingDelete',
		ask: 'reports.recordingDeleteTitle'
	}
} as const satisfies Record<ReportedThing | 'message', Record<string, MessageKey>>;
