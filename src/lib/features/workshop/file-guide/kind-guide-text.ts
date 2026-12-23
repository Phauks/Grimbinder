import type { SharedKind } from '#lib/core/modes/shared-kinds.ts';
import { FILE_GUIDES, type GuideLimit } from '#lib/core/workshop/file-guide/index.ts';
import { maxFile } from '#lib/core/workshop/workshop.ts';
import { guideWriter, type GuideFormat } from '#lib/features/modes/guide-writer.ts';
import { formatMaxBytes } from '#lib/i18n/bytes.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/**
 * What a file of this kind may be, and the most it may weigh (Trevor, 2026-12-23: "Max File
 * Size", "acceptable file types", "in kb/mb"), then the kind's own limits.
 */
export const guideLimits = (kind: SharedKind): GuideLimit[] => [
	{ name: t('workshop.guide.types'), value: t('workshop.guide.json') },
	{ name: t('workshop.guide.maxSize'), value: formatMaxBytes(maxFile(kind)) },
	...FILE_GUIDES[kind].limits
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
