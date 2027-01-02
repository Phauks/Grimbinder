import { SITE_URL } from '#lib/core/brand.ts';
import {
	API_STATUSES,
	API_VERSION,
	apiCall,
	KEY_HEADER,
	type ApiCall
} from '#lib/core/api-guide/index.ts';
import { API_BASE, API_GUIDE_TEXT } from '#lib/core/api-guide/version.ts';
import {
	MAX_WEBHOOKS,
	WEBHOOK_EVENTS,
	type WebhookMessage
} from '#lib/core/protocol/account/webhooks.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** One part of a page; what it has is shown in this order, on the page and in the download. */
export interface IntroPart {
	title?: string;
	text?: string;
	/** Text to copy as it stands, in a box. */
	code?: string;
	/** What to do, numbered. */
	steps?: readonly string[];
	/** A name or number and what it means. */
	rows?: readonly (readonly [name: string, means: string])[];
	/** A button to the page it is about. */
	link?: '/account/api-keys' | '/account/webhooks' | '/changelog';
}

export interface IntroPage {
	/** Its place in the address, `/developer-api/<id>`. */
	id: string;
	title: string;
	parts: readonly IntroPart[];
	/** A call made for real, shown as a call's own example is. */
	example?: { call: ApiCall; withKey: boolean; answer: unknown };
}

const checkKey = apiCall('key');

const webhookExample = JSON.stringify(
	{
		type: 'game.opened',
		timestamp: '2027-01-08T19:00:00.000Z',
		data: { game: 'k3v9x2m7qa' }
	} satisfies WebhookMessage,
	null,
	2
);

/**
 * The pages of Introduction, before the calls (Trevor, 2026-12-27, who named them): the API
 * page's list, the pages and the guide to download all read these.
 */
export function introPages(admin: boolean): readonly IntroPage[] {
	const version = API_VERSION;
	return [
		{
			id: 'api-keys',
			title: t('developers.keys'),
			parts: [
				{ text: t('developers.keys.text'), link: '/account/api-keys' },
				{ title: t('developers.keys.can'), text: t('developers.keys.canText') },
				{ title: t('developers.keys.cannot'), text: t('developers.keys.cannotText') },
				{ title: t('developers.keys.without'), text: t('developers.keys.withoutText') }
			]
		},
		{
			id: 'creating-api-keys',
			title: t('developers.creating'),
			parts: [
				{
					steps: [
						t('developers.creating.open'),
						t('developers.creating.access'),
						t('developers.creating.limit'),
						t('developers.creating.copy')
					],
					link: '/account/api-keys'
				},
				{ title: t('developers.creating.leaked'), text: t('developers.creating.leakedText') }
			]
		},
		{
			id: 'sending-a-call',
			title: t('developers.sending'),
			parts: [
				{ title: t('developers.sending.address'), code: SITE_URL + API_BASE },
				{
					title: t('developers.sending.key'),
					text: t('developers.sending.keyText'),
					code: KEY_HEADER
				},
				{ title: t('developers.sending.from'), text: t('developers.sending.fromText') },
				{ title: t('developers.answer'), text: t('developers.sending.answerText') },
				{
					title: t('developers.sending.agents'),
					text: t('developers.sending.agentsText'),
					code: SITE_URL + API_GUIDE_TEXT
				}
			],
			example: checkKey && { call: checkKey, withKey: true, answer: checkKey.example.answer }
		},
		{
			id: 'error-codes',
			title: t('developers.errors'),
			parts: [
				{
					text: t('developers.errors.text'),
					rows: API_STATUSES.map(([status, means]) => [String(status), means])
				}
			],
			example: checkKey && {
				call: checkKey,
				withKey: false,
				answer: { error: 'This call needs a key.' }
			}
		},
		{
			id: 'webhooks',
			title: t('webhooks.title'),
			parts: [
				{ text: t('developers.webhooks.text'), link: '/account/webhooks' },
				{
					title: t('developers.webhooks.message'),
					text: t('developers.webhooks.messageText'),
					code: webhookExample
				},
				{
					title: t('developers.webhooks.events'),
					rows: WEBHOOK_EVENTS.map((event) => [event, t(`webhooks.event.${event}`)])
				},
				{ title: t('developers.webhooks.check'), text: t('developers.webhooks.checkText') },
				{
					title: t('developers.webhooks.signed'),
					text: t('developers.webhooks.signedText'),
					code: 'webhook-id\nwebhook-timestamp\nwebhook-signature'
				},
				{ title: t('developers.webhooks.again'), text: t('developers.webhooks.againText') }
			]
		},
		{
			id: 'limits',
			title: t('developers.limits'),
			parts: [
				{
					rows: [
						[t('developers.limits.calls'), t('developers.limits.callsText')],
						[t('developers.limits.publishing'), t('developers.limits.publishingText')],
						[t('developers.keys'), t('developers.limits.keysText')],
						[t('webhooks.title'), t('developers.limits.webhooksText', { count: MAX_WEBHOOKS })],
						...(admin
							? [[t('developers.limits.admin'), t('developers.limits.adminText')] as const]
							: [])
					]
				},
				{ text: t('developers.limits.over') }
			]
		},
		{
			id: 'api-versions',
			title: t('developers.versions'),
			parts: [
				{ rows: [[t('developers.version', { version }), t('developers.versions.now')]] },
				{ text: t('developers.versionNote', { version }) },
				{ text: t('developers.versions.keep', { version }), link: '/changelog' }
			]
		}
	];
}
