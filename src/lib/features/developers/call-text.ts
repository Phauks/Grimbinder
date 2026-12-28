import { SITE_URL } from '#lib/core/brand.ts';
import {
	API_VERSION,
	apiCallsFor,
	type ApiCall,
	type CallNeed
} from '#lib/core/api-guide/index.ts';
import checksumScript from '#lib/core/api-guide/publish-checksum.js?raw';
import type { KeyAccess, KeyArea, KeyPart } from '#lib/core/protocol/account/account-keys.ts';
import { areaName, partName } from '#lib/features/account/key-words.ts';
import { guideWriter, type GuideFormat } from '#lib/features/modes/guide-writer.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { introPages, type IntroPage } from './intro.ts';

/** How to work out the checksum a publish carries, as a script to copy. */
export const CHECKSUM_SCRIPT = checksumScript;

/** What a call needs, in the words of the API keys page: "Workshop: Versions, Write". */
export function needText(needs: CallNeed): string {
	if (needs === 'none') return t('developers.needsNone');
	if (needs === 'key') return t('developers.needsAny');
	const [what, access] = needs.split(':') as [string, KeyAccess];
	const [area, part] = what.split('.') as [KeyArea, KeyPart | undefined];
	const name = part ? `${areaName(area)}: ${partName(area, part)}` : areaName(area);
	return t(access === 'read' ? 'developers.read' : 'developers.write', { part: name });
}

/** What each permission a call can do without adds to it. */
export const alsoTexts = ({ also = [] }: ApiCall): string[] =>
	also.map(({ scope, adds }) => t('developers.also', { scope: needText(scope), adds }));

/** The example call, to paste into a terminal. */
export function curl({ method, needs, example }: ApiCall, withKey = needs !== 'none'): string {
	const parts = [`curl ${method === 'GET' ? '' : `-X ${method} `}'${SITE_URL}${example.path}'`];
	if (withKey) parts.push("-H 'Authorization: Bearer <your key>'");
	if (example.body !== undefined) {
		const body = JSON.stringify(example.body, null, 2).replaceAll("'", String.raw`'\''`);
		parts.push("-H 'Content-Type: application/json'", `-d '${body}'`);
	}
	if (example.upload) {
		parts.push("-H 'Content-Type: application/octet-stream'", `--data-binary '@${example.upload}'`);
	}
	return parts.join(' \\\n  ');
}

/** One call made for real: what to send, what comes back, and how to sum what is published. */
export const callFiles = (call: ApiCall) => [
	{ title: t('developers.call'), text: curl(call), name: `${call.id}.sh`, type: 'text/plain' },
	...(call.example.answer === undefined ? [] : [answerFile(call.id, call.example.answer)]),
	...(call.checksum
		? [
				{
					title: t('developers.checksum'),
					text: CHECKSUM_SCRIPT,
					name: 'checksum.js',
					type: 'text/javascript'
				}
			]
		: [])
];

/** The same for a page of Introduction that has one. */
export const introFiles = ({ id, example }: IntroPage) =>
	example && [
		{
			title: t('developers.call'),
			text: curl(example.call, example.withKey),
			name: `${id}.sh`,
			type: 'text/plain'
		},
		answerFile(id, example.answer)
	];

const answerFile = (id: string, answer: unknown) => ({
	title: t('developers.answer'),
	text: JSON.stringify(answer, null, 2),
	name: `${id}-answer.json`
});

/** The page as one file to download, for a person or an AI agent; all an admin sees, for one. */
export function apiGuideText(format: GuideFormat, admin: boolean): string {
	const { heading, code, block, fields, line, text } = guideWriter(format);
	const version = API_VERSION;
	heading(1, `${t('developers.apiName')}: ${t('developers.version', { version })}`);
	for (const page of introPages(admin)) {
		heading(2, page.title);
		for (const part of page.parts) {
			if (part.title) heading(3, part.title);
			if (part.text) line(part.text);
			if (part.code) line(code(part.code));
			part.steps?.forEach((step, i) => line(`${i + 1}. ${step}`));
			for (const [name, means] of part.rows ?? []) line(`${name}: ${means}`);
		}
	}
	for (const group of apiCallsFor(admin)) {
		for (const call of group.calls) {
			heading(2, `${t(`developers.group.${group.id}`)}: ${call.name}`);
			line(code(`${call.method} ${SITE_URL}${call.path}`));
			if (call.orAt) line(code(`${call.method} ${SITE_URL}${call.orAt}`));
			line(call.about);
			line(`${t('developers.needs')}: ${needText(call.needs)}`);
			for (const each of alsoTexts(call)) line(each);
			for (const note of call.notes) line(note);
			for (const each of call.fields) {
				heading(3, each.title);
				if (each.about) line(each.about);
				fields([...each.fields]);
			}
			if (call.example.body !== undefined) {
				heading(3, t('developers.call'));
				block(call.example.body);
			}
			if (call.example.answer !== undefined) {
				heading(3, t('developers.answer'));
				block(call.example.answer);
			}
		}
	}
	heading(2, t('developers.checksum'));
	const fence = format === 'md' ? ['```js', '```'] : ['', ''];
	line([fence[0], CHECKSUM_SCRIPT.trimEnd(), fence[1]].join('\n').trim());
	return text();
}
