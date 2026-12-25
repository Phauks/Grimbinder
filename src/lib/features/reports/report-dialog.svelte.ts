import {
	PRIVATE_REPORT_KINDS,
	type MessageRef,
	type ReportKind,
	type ReportTarget
} from '#lib/core/protocol/reports/reports-protocol.ts';

export interface ReportStart {
	kind?: ReportKind;
	title?: string;
	/** What the description starts with, such as the chat message being reported. */
	body?: string;
	/** Problem details or diagnostics, shown in the form and sent only if the person keeps them. */
	details?: string;
	/** The message between accounts it is about. */
	message?: MessageRef;
	/** The account, game, group or Workshop item it is about. */
	about?: ReportTarget;
}

/**
 * Opens the one Report form (ReportDialog) for harm, security problems and Workshop items, or
 * the Feedback window (forum/FeedbackDialog) for anything asked of the app itself (Trevor,
 * 2026-12-25), from anywhere. Both are mounted in errors/ErrorNotice.
 */
class ReportDialogState {
	/** The Report form is open. */
	open = $state(false);
	/** The Feedback window is. */
	asking = $state(false);
	start = $state<ReportStart>({});
	/** Bumped on every show, so the form resets even when opened twice the same way. */
	opened = $state(0);

	show(start: ReportStart = {}): void {
		this.start = start;
		this.opened++;
		this.open = !!start.kind && PRIVATE_REPORT_KINDS.includes(start.kind);
		this.asking = !this.open;
	}
}

export const reportDialog = new ReportDialogState();
