/**
 * The roles people apply for on the Contribute page (M220; Trevor, 2026-12-28: "recruit people to
 * help. Ie) admin, moderation, other potential items"), each with what it does and what it takes.
 */
import { AGES } from '#lib/core/ages.ts';
import type { PlainMessageKey } from '#lib/i18n/catalog.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

export const ROLES = ['moderator', 'admin', 'tester', 'translator'] as const;
export type Role = (typeof ROLES)[number];

/** Roles that read what people reported, so only adults apply (core/ages.ts `moderator`). */
export const ADULT_ROLES: readonly Role[] = ['moderator', 'admin'];

export const ROLE_ICONS: Record<Role, IconSlot> = {
	moderator: 'protected',
	admin: 'accounts',
	tester: 'diagnostics',
	translator: 'language'
};

/** Each role's words. Keys are written out in full so the build can find them. */
const WORDS: Record<
	Role,
	{
		name: PlainMessageKey;
		line: PlainMessageKey;
		does: readonly PlainMessageKey[];
		/** What it asks of someone, beyond the age and sign-in step an adult role also lists. */
		needs: PlainMessageKey;
	}
> = {
	moderator: {
		name: 'contribute.moderator',
		line: 'contribute.moderator.line',
		does: [
			'contribute.moderator.read',
			'contribute.moderator.hide',
			'contribute.moderator.suspend'
		],
		needs: 'contribute.moderator.rules'
	},
	admin: {
		name: 'contribute.admin',
		line: 'contribute.admin.line',
		does: ['contribute.admin.accounts', 'contribute.admin.reports', 'contribute.admin.upkeep'],
		needs: 'contribute.admin.rules'
	},
	tester: {
		name: 'contribute.tester',
		line: 'contribute.tester.line',
		does: ['contribute.tester.play', 'contribute.tester.report'],
		needs: 'contribute.tester.need'
	},
	translator: {
		name: 'contribute.translator',
		line: 'contribute.translator.line',
		does: ['contribute.translator.words', 'contribute.translator.check'],
		needs: 'contribute.translator.need'
	}
};

export const roleName = (role: Role): string => t(WORDS[role].name);
export const roleLine = (role: Role): string => t(WORDS[role].line);
export const roleDoes = (role: Role): { name: string }[] =>
	WORDS[role].does.map((key) => ({ name: t(key) }));

export function roleNeeds(role: Role): { name: string }[] {
	const own = { name: t(WORDS[role].needs) };
	if (!ADULT_ROLES.includes(role)) return [own];
	return [
		{ name: t('contribute.need.adult', { age: AGES.moderator }) },
		{ name: t('contribute.need.step') },
		own
	];
}
