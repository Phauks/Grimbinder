import { APP_NAME } from '#lib/core/brand.ts';

/** Words every feature shares. */
export const common = {
	'common.cancel': 'Cancel',
	'common.clear': 'Clear',
	'common.close': 'Close',
	'common.readAloud': 'Read aloud',
	'common.stopReading': 'Stop reading',
	'common.slowConnection': 'Slow connection',
	'common.noVoice': 'Read aloud: this device has no voice of its own',
	'common.moreTabs': 'More tabs',
	'common.searchShortcut': 'Search (press /)',
	'common.searchReminders': 'Search reminders',
	'common.confirm': 'Confirm',
	'common.typeBelow': 'To confirm, type:',
	'common.typeToConfirm': 'Type {phrase} to confirm',
	'common.none': 'None',
	'common.crumbs': 'Breadcrumbs',
	'common.putDown': 'Put down',
	'common.aboutReminder': 'About this reminder',
	'common.moreReminderActions': 'More reminder actions',
	'common.morePageActions': 'More actions',
	'common.reminderNumber': 'Number',
	'common.reminderRun': 'Token',
	'common.hideContents': 'Hide contents',
	'common.showPassword': 'Show password',
	'common.seat': 'Seat {number}',
	'common.seatWithName': '{seat} ({name})',
	/** The board's heading for a screen reader, when its script has no name. */
	'common.board': 'Board',
	/** Read out after a reminder's name: where it is. */
	'common.onSeat': 'On {seat}',
	'common.notInPlay': 'Not in play',
	'common.inPlay': 'In play',
	'common.save': 'Save',
	'common.saved': 'Saved',
	'common.saveNew': 'Save as new',
	'common.copyJson': 'Copy JSON',
	'common.gameOpening': 'Opening the game…',
	'common.gameMissing': 'There is no saved game here on this device.',
	'common.gameNeedsGame':
		'This game plays {game}, which is now a Workshop game. Add {game} to your Library from the Workshop, then open this again.',
	'common.gameMissingGameShort': 'Needs {game} from the Workshop',
	'common.gameTooNew': `This game was saved by a newer version of ${APP_NAME}. Refresh to update, then open it again.`,
	'common.players': { one: '{count} player', other: '{count} players' },
	'common.back': 'Back',
	'common.undo': 'Undo'
} as const;
