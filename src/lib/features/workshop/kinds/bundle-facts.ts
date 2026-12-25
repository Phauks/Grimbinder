/** A collection's facts of its own: how much of it the Library has, and whether updates come. */
import { versionLabel } from '#lib/core/workshop/workshop-version.ts';
import type { WorkshopPage } from '#lib/core/workshop/workshop.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { isKept, libraryVersion } from '../workshop-library.svelte.ts';
import type { KindFact } from './kind-view.ts';

export function bundleFacts({ item, needs }: WorkshopPage): KindFact[] {
	const held = needs.filter((need) => item.needs.includes(need.id));
	const have = held.filter((need) => libraryVersion(need.id) !== undefined).length;
	const version = libraryVersion(item.id);
	const updates =
		version === undefined
			? t('workshop.updatesOff')
			: isKept(item.id)
				? t('workshop.updates.keep', { version: versionLabel(version) })
				: t('workshop.updatesOn');
	return [
		{
			label: t('workshop.fact.inLibrary'),
			value: t('workshop.haveOf', { have, count: held.length }),
			testid: 'bundle-have'
		},
		{ label: t('workshop.fact.updates'), value: updates, testid: 'bundle-updates' }
	];
}
