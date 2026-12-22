import {
	ELECTION_EXAMPLE,
	ELECTION_GUIDE,
	ELECTION_GUIDE_INTRO,
	GUIDE_INTRO,
	FILE_GUIDE_SECTIONS,
	GUIDE_TOP,
	MINIMAL_EXAMPLE
} from '#lib/core/modes/format-guide.ts';
import { GAME_MODE_FORMAT, GAME_MODE_REVISION, gameModeById } from '#lib/core/modes/index.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { guideWriter, type GuideFormat } from './guide-writer.ts';
import { modeLabel } from './labels.ts';

/**
 * The whole "Writing a mode file" guide as one file to download, Markdown or plain text
 * (Trevor, 2026-10-18), drawn from the same format guide the dialog shows so the two never
 * drift apart.
 */
export function guideText(format: GuideFormat): string {
	const { md, heading, code, block, fields, line, text } = guideWriter(format);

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
		for (const k of p.kinds) {
			line(
				md ? `**${code(`"kind": "${k.kind}"`)}**: ${k.about}` : `"kind": "${k.kind}": ${k.about}`
			);
			fields(k.fields);
		}
	}
	heading(2, t('modes.guide.full'));
	block(gameModeById('whale-buffet'));
	heading(2, t('modes.guide.election'));
	for (const words of ELECTION_GUIDE_INTRO) line(words);
	for (const o of ELECTION_GUIDE) {
		heading(3, code(o.path));
		line(`${o.about} ${o.list ? t('modes.guide.list') : t('modes.guide.object')}`);
		fields(o.fields);
	}
	heading(3, t('modes.guide.electionExample'));
	block(ELECTION_EXAMPLE);
	return text();
}
