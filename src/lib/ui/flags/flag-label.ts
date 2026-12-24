import { isCountryFlag } from '#lib/core/profile/country-flags.ts';
import { countryName } from '#lib/core/profile/country-names.ts';
import type { FlagId, ShownFlags } from '#lib/core/profile/flags.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** What the flag is called in the picker, such as "Transgender". */
export function flagName(id: FlagId): string {
	return isCountryFlag(id) ? countryName(id) : t(`player.flag.${id}`);
}

/** What a screen reader says for a flag on its own, such as "Transgender flag". */
export function flagLabel(id: FlagId): string {
	return t('player.flag.label', { name: flagName(id) });
}

/** Someone's flags in words, for a control whose label speaks for all it shows. */
export function flagLabels(flags: ShownFlags | undefined): string[] {
	return flags?.ids.map(flagLabel) ?? [];
}

/** The line a report of someone's profile carries about the flags on it; none without any. */
export function flagsReported(flags: ShownFlags | undefined): string[] {
	return flags ? [t('reports.about.flags', { flags: flags.ids.map(flagName).join(', ') })] : [];
}
