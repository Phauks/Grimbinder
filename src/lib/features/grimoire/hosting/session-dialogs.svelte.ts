/**
 * The dialogs More's Session opens (PaneSession). They live with the board, not the pane's
 * view, so they stay open when a phone's sheet closes under them or the view changes.
 */
class SessionDialogs {
	transfer = $state(false);
	closeRoom = $state(false);
	listing = $state(false);
	/** The game whose Session has been opened, so its room map opens by itself only once. */
	mapShownFor: string | undefined;
}

export const sessionDialogs = new SessionDialogs();
