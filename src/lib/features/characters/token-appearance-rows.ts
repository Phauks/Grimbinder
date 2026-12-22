import {
	ICON_SCALE,
	REMINDER_LABEL_WIDTH,
	TOKEN_SCALE,
	type TokenAppearance
} from '#lib/ui/token/token-appearance.ts';

/**
 * The token look's sizes and switches as setting rows, one entry each, so Theme > Character tokens
 * and the player's own settings draw the same row from one place (Trevor, 2026-10-27: players
 * get the Storyteller's text and token sizes).
 */
export const TOKEN_APPEARANCE_ROWS = {
	tokenScale: {
		label: 'characters.tokenSize',
		help: 'characters.tokenSizeHelp',
		range: TOKEN_SCALE
	},
	tokenIconScale: {
		label: 'characters.tokenIconSize',
		help: 'characters.tokenIconSizeHelp',
		range: ICON_SCALE
	},
	nightBadges: { label: 'characters.nightBadges', help: 'characters.nightBadgesHelp' },
	reminderCount: { label: 'characters.reminderCount', help: 'characters.reminderCountHelp' },
	badgeScale: {
		label: 'characters.badgeSize',
		help: 'characters.badgeSizeHelp',
		range: TOKEN_SCALE
	},
	reminderScale: {
		label: 'characters.reminderSize',
		help: 'characters.reminderSizeHelp',
		range: TOKEN_SCALE
	},
	reminderIconScale: {
		label: 'characters.reminderIconSize',
		help: 'characters.reminderIconSizeHelp',
		range: ICON_SCALE
	},
	reminderLabelWidth: {
		label: 'characters.reminderLabelWidth',
		help: 'characters.reminderLabelWidthHelp',
		range: REMINDER_LABEL_WIDTH
	},
	reminderLabelWrap: {
		label: 'characters.reminderLabelWrap',
		help: 'characters.reminderLabelWrapHelp'
	},
	inlineNameTextScale: {
		label: 'characters.inlineNameTextSize',
		help: 'characters.inlineNameTextSizeHelp',
		range: TOKEN_SCALE
	},
	inlineNameIconScale: {
		label: 'characters.inlineNameIconSize',
		help: 'characters.inlineNameIconSizeHelp',
		range: TOKEN_SCALE
	},
	inlineNameBadgeScale: {
		label: 'characters.inlineNameBadgeSize',
		help: 'characters.inlineNameBadgeSizeHelp',
		range: TOKEN_SCALE
	},
	inlineReminderScale: {
		label: 'characters.inlineReminderSize',
		help: 'characters.inlineReminderSizeHelp',
		range: TOKEN_SCALE
	},
	inlineReminderIconScale: {
		label: 'characters.inlineReminderIconSize',
		help: 'characters.inlineReminderIconSizeHelp',
		range: TOKEN_SCALE
	},
	inlineReminderBadgeScale: {
		label: 'characters.inlineReminderBadgeSize',
		help: 'characters.inlineReminderBadgeSizeHelp',
		range: TOKEN_SCALE
	}
} as const satisfies Partial<
	Record<
		keyof TokenAppearance,
		{ label: string; help: string; range?: { min: number; max: number; step: number } }
	>
>;

export type TokenAppearanceRowKey = keyof typeof TOKEN_APPEARANCE_ROWS;
