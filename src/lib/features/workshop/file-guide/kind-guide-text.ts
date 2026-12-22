import type { SharedKind } from '#lib/core/modes/shared-kinds.ts';
import { FILE_GUIDES, type GuideLimit } from '#lib/core/workshop/file-guide/index.ts';
import { maxFile } from '#lib/core/workshop/workshop.ts';
import { guideWriter, type GuideFormat } from '#lib/features/modes/guide-writer.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';

/** A kind's own limits, then the size every file of it is held to. */
export const guideLimits = (kind: SharedKind): GuideLimit[] => [
	...FILE_GUIDES[kind].limits,
	{
		name: t('workshop.guide.largest'),
		value: t('workshop.guide.characters', { count: intl.number(maxFile(kind)) })
	}
];

/** One kind's page of the File guide as one file to download. */
export function kindGuideText(kind: SharedKind, format: GuideFormat): string {
	const guide = FILE_GUIDES[kind];
	const { heading, code, block, fields, kinds, line, text } = guideWriter(format);
	heading(1, `${t('workshop.guide.title')}: ${t(`workshop.kinds.${kind}`)}`);
	line(guide.about);
	for (const limit of guideLimits(kind)) line(`${limit.name}: ${limit.value}`);
	for (const note of guide.notes) line(note);
	for (const object of guide.objects) {
		heading(2, object.path ? code(object.path) : t('workshop.guide.file'));
		line(
			object.holds === 'object'
				? object.about
				: `${object.about} ${t(`modes.guide.${object.holds}`)}`
		);
		fields(object.fields);
		kinds(object.kinds);
	}
	heading(2, t('workshop.guide.example'));
	block(guide.example);
	return text();
}
