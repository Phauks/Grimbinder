import type { GuideField, GuideKind } from '#lib/core/modes/guide-fields.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** Writes a file guide out as one file to download, Markdown or plain text. */
export type GuideFormat = 'md' | 'txt';

export function guideWriter(format: GuideFormat) {
	const md = format === 'md';
	const out: string[] = [];
	const heading = (level: number, text: string) => {
		if (md) out.push(`${'#'.repeat(level)} ${text}`, '');
		else out.push(text, (level === 1 ? '=' : '-').repeat(text.length), '');
	};
	const code = (text: string) => (md ? `\`${text}\`` : text);
	const block = (json: unknown) => {
		const text = JSON.stringify(json, null, 2);
		out.push(...(md ? ['```json', text, '```'] : text.split('\n').map((l) => `    ${l}`)), '');
	};
	const required = (f: GuideField) =>
		f.required ? t('modes.guide.required') : t('modes.guide.optional');
	const values = (f: GuideField) =>
		f.values ? ` ${t('modes.guide.values')} ${f.values.map(code).join(', ')}` : '';
	const fields = (list: GuideField[]) => {
		if (list.length === 0) return;
		if (md) {
			out.push(
				`| ${t('modes.guide.colField')} | ${t('modes.guide.colType')} | ${t('modes.guide.colRequired')} | ${t('modes.guide.colAbout')} |`,
				'| --- | --- | --- | --- |'
			);
			for (const f of list)
				out.push(
					`| ${code(f.name)} | ${f.type} | ${required(f)} | ${(f.about + values(f)).replaceAll('|', '\\|')} |`
				);
		} else {
			for (const f of list)
				out.push(`${f.name} (${f.type}, ${required(f)}): ${f.about}${values(f)}`);
		}
		out.push('');
	};
	/** Each shape of an object told apart by `kind`, with the fields it adds. */
	const kinds = (list: readonly GuideKind[]) => {
		for (const k of list) {
			const kind = `"kind": "${k.kind}"`;
			out.push(md ? `**${code(kind)}**: ${k.about}` : `${kind}: ${k.about}`, '');
			fields(k.fields);
		}
	};
	return {
		heading,
		code,
		block,
		fields,
		kinds,
		/** A paragraph. */
		line: (text: string) => out.push(text, ''),
		text: () => out.join('\n').trimEnd() + '\n'
	};
}
