/**
 * The one look of every email the app sends (Trevor, 2026-12-23, who picked "B. Follows the
 * phone"): the app's logo over the saloon at midnight (Trevor, 2026-12-23: "make sure emails use
 * our new logo"), on a light page, dark where the mail app is in dark mode.
 * An email says what it says once, as blocks; this file makes both the designed version and the
 * plain text one from them.
 *
 * Mail apps are not browsers, so this is not app CSS:
 * - layout is tables and inline styles in px, which is what Outlook and Gmail keep;
 * - Gmail ignores `prefers-color-scheme` and recolours a light email itself, so the inline
 *   colours are the light ones and only the `<style>` block holds the dark ones;
 * - the picture travels inside the email (`cid:`). Opening one asks our servers for nothing, so
 *   nobody can be tracked by it, and where it still isn't shown the app's name stands in its place.
 */
import { APP_NAME, BRAND, SITE_URL } from '../../src/lib/core/brand.ts';
import { SALOON_PNG } from './email-picture.ts';

/** One part of an email, top to bottom. */
export type EmailBlock =
	/** Running text. The support address in it becomes a link. */
	| { text: string }
	/** Small print. */
	| { note: string }
	/** A code to type in, shown large. */
	| { code: string }
	/** The one thing to press. `lead` is the line before the address in the plain text version. */
	| { button: string; url: string; lead: string }
	/** Names and what they are, such as the new address. */
	| { facts: [name: string, value: string][] };

export interface EmailContent {
	subject: string;
	/** The line an inbox shows after the subject. */
	preview: string;
	heading: string;
	blocks: EmailBlock[];
}

const PICTURE_ID = 'saloon';

/** The picture every designed email carries, as Email Service takes it. */
export const EMAIL_PICTURE = {
	content: SALOON_PNG,
	filename: 'saloon.png',
	type: 'image/png',
	disposition: 'inline',
	contentId: PICTURE_ID
} as const;

const LIGHT = {
	page: '#e3e7f3',
	sheet: '#ffffff',
	ink: '#161a30',
	muted: '#525a7c',
	heading: '#161a30',
	panel: '#eef0f9',
	line: '#d3d8ea',
	button: '#1d2656',
	onButton: '#ffffff',
	link: '#2f43a0'
};

/** The Midnight theme's colours (src/lib/ui/themes/midnight). */
const DARK: typeof LIGHT = {
	page: '#0c0f1e',
	sheet: '#161a30',
	ink: '#e8eaf6',
	muted: '#a7add0',
	heading: '#f3cf8e',
	panel: '#0c0f1e',
	line: '#3a426e',
	button: '#f3cf8e',
	onButton: '#0c0f1e',
	link: '#f3cf8e'
};

/** The picture's night sky, behind it and behind the name that replaces it. */
const SKY = '#0e1434';
const LAMP = '#f3cf8e';

const FONT = `font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;`;

const STYLE = [
	':root{color-scheme:light dark}',
	'@media (max-width:480px){.pad{padding-left:22px!important;padding-right:22px!important}}',
	// A desktop mail app: more room round the words, larger text, and a button its own size.
	'@media (min-width:640px){.pad{padding:38px 56px 44px!important}.heading{font-size:28px!important;line-height:36px!important}',
	'.code{font-size:54px!important;line-height:64px!important;letter-spacing:16px!important;padding-left:16px!important}',
	'.fit{width:auto!important}.fit a{padding:15px 44px!important}}',
	'@media (prefers-color-scheme:dark){',
	`.page{background:${DARK.page}!important}`,
	`.sheet{background:${DARK.sheet}!important}`,
	`.ink{color:${DARK.ink}!important}`,
	`.muted{color:${DARK.muted}!important}`,
	`.heading{color:${DARK.heading}!important}`,
	`.panel{background:${DARK.panel}!important;border-color:${DARK.line}!important}`,
	`.button{background:${DARK.button}!important;color:${DARK.onButton}!important}`,
	`.link{color:${DARK.link}!important}`,
	'}'
].join('');

const PANEL = `background:${LIGHT.panel};border:1px solid ${LIGHT.line};border-radius:10px`;

/** Text made safe inside HTML: an email can hold what a person typed. */
function escapeHtml(text: string): string {
	return text
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;');
}

function table(attributes: string, rows: string): string {
	return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" ${attributes}>${rows}</table>`;
}

const SUPPORT_LINK = `<a class="link" href="mailto:${BRAND.supportEmail}" style="color:${LIGHT.link}">${BRAND.supportEmail}</a>`;

function blockHtml(block: EmailBlock): string {
	if ('code' in block) {
		// One run of digits, spaced by style alone, so a double tap copies the code as it is.
		return table(
			'',
			`<tr><td class="panel heading code" align="center" bgcolor="${LIGHT.panel}" style="${FONT}${PANEL};padding:18px 0 18px 10px;font-size:40px;line-height:48px;font-weight:700;letter-spacing:10px;color:${LIGHT.heading}">${escapeHtml(block.code)}</td></tr>`
		);
	}
	if ('button' in block) {
		return table(
			'class="fit"',
			`<tr><td class="button" align="center" bgcolor="${LIGHT.button}" style="background:${LIGHT.button};border-radius:10px"><a class="button" href="${escapeHtml(block.url)}" style="${FONT}display:block;border-radius:10px;padding:14px 20px;font-size:17px;line-height:22px;font-weight:700;color:${LIGHT.onButton};text-decoration:none">${escapeHtml(block.button)}</a></td></tr>`
		);
	}
	if ('facts' in block) {
		const facts = block.facts.map(
			([name, value]) =>
				`<p class="muted" style="${FONT}margin:0;font-size:14px;line-height:20px;color:${LIGHT.muted}">${escapeHtml(name)}</p>` +
				`<p class="ink" style="${FONT}margin:0 0 12px;font-size:17px;line-height:25px;font-weight:600;color:${LIGHT.ink};overflow-wrap:anywhere;white-space:pre-line">${escapeHtml(value)}</p>`
		);
		return table(
			`class="panel" bgcolor="${LIGHT.panel}" style="${PANEL}"`,
			`<tr><td style="padding:14px 18px 2px">${facts.join('')}</td></tr>`
		);
	}
	if ('note' in block) {
		return `<p class="muted" style="${FONT}margin:0;font-size:14px;line-height:21px;color:${LIGHT.muted}">${escapeHtml(block.note)}</p>`;
	}
	const text = escapeHtml(block.text).replaceAll(BRAND.supportEmail, SUPPORT_LINK);
	return `<p class="ink" style="${FONT}margin:0;font-size:17px;line-height:26px;color:${LIGHT.ink}">${text}</p>`;
}

/** The designed version, a whole HTML page. */
export function emailHtml({ subject, preview, heading, blocks }: EmailContent): string {
	const gap = '<div style="height:18px;line-height:18px;font-size:0">&nbsp;</div>';
	const picture = `<tr><td align="center" bgcolor="${SKY}" style="background:${SKY};border-radius:14px 14px 0 0;font-size:0;line-height:0"><img src="cid:${PICTURE_ID}" width="680" alt="${escapeHtml(APP_NAME)}" style="${FONT}display:block;width:100%;height:auto;border-radius:14px 14px 0 0;font-size:21px;line-height:76px;font-weight:700;color:${LAMP};text-align:center"></td></tr>`;
	const words = `<tr><td class="pad" style="padding:26px 32px 30px"><h1 class="heading" style="${FONT}margin:0 0 16px;font-size:25px;line-height:32px;font-weight:700;color:${LIGHT.heading}">${escapeHtml(heading)}</h1>${blocks.map(blockHtml).join(gap)}</td></tr>`;
	const sheet = table(
		`class="sheet" bgcolor="${LIGHT.sheet}" style="max-width:680px;background:${LIGHT.sheet};border-radius:14px"`,
		picture + words
	);
	const foot = `<p class="muted" style="${FONT}margin:18px 0 0;font-size:13px;line-height:20px;color:${LIGHT.muted}"><a class="muted" href="${SITE_URL}" style="color:${LIGHT.muted}">${BRAND.domain}</a><br><a class="muted" href="mailto:${BRAND.supportEmail}" style="color:${LIGHT.muted}">${BRAND.supportEmail}</a></p>`;
	const page = table(
		`class="page" bgcolor="${LIGHT.page}" style="background:${LIGHT.page}"`,
		`<tr><td align="center" style="padding:20px 10px 28px">${sheet}${foot}</td></tr>`
	);
	return (
		'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">' +
		'<meta name="viewport" content="width=device-width,initial-scale=1">' +
		'<meta name="color-scheme" content="light dark">' +
		`<title>${escapeHtml(subject)}</title><style>${STYLE}</style></head>` +
		`<body class="page" bgcolor="${LIGHT.page}" style="margin:0;padding:0;background:${LIGHT.page}">` +
		`<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(preview)}</div>` +
		`${page}</body></html>`
	);
}

function blockText(block: EmailBlock): string {
	if ('code' in block) return block.code;
	if ('button' in block) return `${block.lead}\n${block.url}`;
	if ('facts' in block) return block.facts.map(([name, value]) => `${name}: ${value}`).join('\n');
	return 'note' in block ? block.note : block.text;
}

/** The plain text version, for mail apps and people who read that one. */
export function emailText({ heading, blocks }: EmailContent): string {
	return [
		heading,
		...blocks.map(blockText),
		`${APP_NAME}\n${SITE_URL}\n${BRAND.supportEmail}`
	].join('\n\n');
}
