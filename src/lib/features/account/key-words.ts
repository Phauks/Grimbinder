/** The names the API keys page and dialogs give each category and part. */
import { t } from '#lib/i18n/locale.svelte.ts';
import type { KeyArea, KeyPart } from '#lib/core/protocol/account/account-keys.ts';

export const areaName = (area: KeyArea): string => t(`api-keys.area.${area}`);

/** Every part has a name in api-keys.ts; the template key is too wide for `t` to see that. */
export const partName = (area: KeyArea, part: KeyPart): string =>
	t(`api-keys.part.${area}.${part}` as 'api-keys.part.workshop.items');
