/**
 * Whether the player's Profile dialog is open (Trevor, 2026-11-15, option E): the menu's Profile
 * opens it over a game, where its page would mean leaving the board.
 */
class ProfileDialogState {
	open = $state(false);

	show(): void {
		this.open = true;
	}
}

export const profileDialog = new ProfileDialogState();
