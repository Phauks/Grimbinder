/** The words for who a Workshop item is for: who can see it, and what an added person may do. */
import {
	SHARE_ROLES,
	WORKSHOP_ACCESS,
	type ShareRole,
	type WorkshopAccess
} from '#lib/core/workshop/workshop-share.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** "Who can see it", as the Share window and Publish offer it. */
export const accessOptions = (): { value: WorkshopAccess; label: string; description: string }[] =>
	WORKSHOP_ACCESS.map((value) => ({
		value,
		label: t(`workshop.access.${value}`),
		description: t(`workshop.accessNote.${value}`)
	}));

export const roleOptions = (): { value: ShareRole; label: string }[] =>
	SHARE_ROLES.map((value) => ({ value, label: t(`workshop.role.${value}`) }));
