import { t } from '#lib/i18n/locale.svelte.ts';

/**
 * Setting up OBS to stream a game (Trevor, 2026-12-25, "A: Its own window, with pictures"), as
 * ObsSteps.svelte shows it.
 */

/**
 * What the steps were last done in, from start to end, for the line under them (Trevor,
 * 2026-12-25: "Show what version of OBS settings have been verified against"). Only ever what
 * somebody really tried: do every step again in the new version before changing it.
 */
export const OBS_CHECKED = { version: '33.0.3', system: 'Linux', at: '2026-12-25T18:54Z' } as const;

export const OBS_WEBSITE = 'https://obsproject.com';

/** What OBS calls each thing a step or its picture names, letter for letter. */
export const OBS = {
	wizard: 'Auto-Configuration Wizard',
	optimize: 'Optimize for streaming',
	connect: 'Connect Account',
	sources: 'Sources',
	add: '+',
	browser: 'Browser',
	addNew: 'Add a new Browser',
	properties: 'Properties for ‘Browser’',
	url: 'URL',
	width: 'Width',
	height: 'Height',
	audio: 'Control audio via OBS',
	mixer: 'Audio Mixer',
	desktop: 'Desktop Audio',
	mic: 'Mic/Aux',
	advanced: 'Settings > Advanced',
	delay: 'Stream Delay',
	enable: 'Enable',
	duration: 'Duration',
	controls: 'Controls',
	start: 'Start Streaming',
	record: 'Start Recording',
	fit: 'Edit > Transform > Fit to screen',
	acceleration: 'Enable Browser Source Hardware Acceleration'
} as const;

export type ObsPart = 'get' | 'add' | 'fill' | 'mute' | 'delay' | 'start';

export interface ObsStep {
	part: ObsPart;
	title: string;
	text: string;
}

export function obsSteps(): readonly ObsStep[] {
	return [
		{ part: 'get', title: t('obs.get'), text: t('obs.get.how') },
		{
			part: 'add',
			title: t('obs.add'),
			text: t('obs.add.how', {
				sources: OBS.sources,
				plus: OBS.add,
				browser: OBS.browser,
				addNew: OBS.addNew
			})
		},
		{
			part: 'fill',
			title: t('obs.fill'),
			text: t('obs.fill.how', {
				url: OBS.url,
				width: OBS.width,
				height: OBS.height,
				audio: OBS.audio
			})
		},
		{
			part: 'mute',
			title: t('obs.mute'),
			text: t('obs.mute.how', {
				mixer: OBS.mixer,
				desktop: OBS.desktop,
				mic: OBS.mic,
				voice: t('stream.voice')
			})
		},
		{
			part: 'delay',
			title: t('obs.delay'),
			text: t('obs.delay.how', { advanced: OBS.advanced, delay: OBS.delay })
		},
		{
			part: 'start',
			title: t('obs.start'),
			text: t('obs.start.how', { browser: OBS.browser, start: OBS.start })
		}
	];
}

/** What goes wrong, or comes next: each with what to do. */
export const obsHelp = (): readonly { when: string; text: string }[] => [
	{
		when: t('obs.next'),
		text: t('obs.next.how', { browser: OBS.browser, sources: OBS.sources, url: OBS.url })
	},
	{ when: t('obs.size'), text: t('obs.size.how', { fit: OBS.fit }) },
	{
		when: t('obs.black'),
		text: t('obs.black.how', { advanced: OBS.advanced, acceleration: OBS.acceleration })
	}
];

/** The day the steps were checked, as the reader's own calendar has it. */
export const obsCheckedOn = (timeZone?: string): string =>
	new Date(OBS_CHECKED.at).toLocaleDateString('en-GB', {
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		timeZone
	});

/** The longest first, so "Add a new Browser" isn't found as "Browser". */
const names = (): string[] =>
	[...Object.values(OBS), t('stream.voice')].sort((a, b) => b.length - a.length);

/** `text` in parts, those that are written on a button or setting marked, to stand out. */
export function namedParts(text: string): { text: string; named: boolean }[] {
	const all = names();
	const escaped = all.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
	return text
		.split(new RegExp(`(${escaped.join('|')})`))
		.filter((part) => part !== '')
		.map((part) => ({ text: part, named: all.includes(part) }));
}
