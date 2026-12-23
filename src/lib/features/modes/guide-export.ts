import {
	GUIDE_INTRO,
	FILE_GUIDE_SECTIONS,
	GUIDE_TOP,
	MINIMAL_EXAMPLE
} from '#lib/core/modes/format-guide.ts';
import { GAME_MODE_FORMAT, GAME_MODE_REVISION, gameModeById } from '#lib/core/modes/index.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { guideWriter, type GuideFormat } from './guide-writer.ts';
import { modeLabel } from './labels.ts';
import { TABLE_GUIDES } from './table-guides.ts';

/**
 * The whole "Writing a mode file" guide as one file to download, Markdown or plain text
 * (Trevor, 2026-10-18), drawn from the same format guide the dialog shows so the two never
 * drift apart.
 */
export function guideText(format: GuideFormat): string {
	const { heading, code, block, fields, kinds, line, text } = guideWriter(format);

	heading(1, t('modes.guide.title'));
	line(t('modes.guide.version', { format: GAME_MODE_FORMAT, revision: GAME_MODE_REVISION }));
	for (const words of GUIDE_INTRO) line(words);
	heading(2, t('modes.guide.example'));
	block(MINIMAL_EXAMPLE);
	heading(2, t('modes.guide.top'));
	fields(GUIDE_TOP);
	heading(2, t('modes.guide.parts'));
	line(t('modes.guide.cite'));
	for (const p of FILE_GUIDE_SECTIONS) {
		heading(3, `${modeLabel('part', p.part)} (${code(p.part)})`);
		line(`${p.about} ${p.list ? t('modes.guide.list') : t('modes.guide.object')}`);
		fields(p.fields);
		kinds(p.kinds);
	}
	heading(2, t('modes.guide.full'));
	block(gameModeById('whale-buffet'));
	for (const guide of TABLE_GUIDES) {
		heading(2, t(guide.title));
		for (const words of guide.intro) line(words);
		for (const o of guide.objects) {
			heading(3, code(o.path));
			line(`${o.about} ${t(`modes.guide.${o.holds}`)}`);
			fields(o.fields);
			kinds(o.kinds);
		}
		heading(3, t('modes.guide.wholeExample'));
		block(guide.example);
	}
	return text();
}
