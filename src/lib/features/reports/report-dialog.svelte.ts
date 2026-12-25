import type {
	MessageRef,
	ReportKind,
	ReportTarget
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

/** Opens the one Report form (ReportDialog, in errors/ErrorNotice) from anywhere. */
class ReportDialogState {
	open = $state(false);
	start = $state<ReportStart>({});
	/** Bumped on every show, so the form resets even when opened twice the same way. */
	opened = $state(0);

	show(start: ReportStart = {}): void {
		this.start = start;
		this.opened++;
		this.open = true;
	}
}

export const reportDialog = new ReportDialogState();
