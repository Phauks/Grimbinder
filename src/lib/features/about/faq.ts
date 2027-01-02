import { BRAND, SITE_URL } from '#lib/core/brand.ts';
import { versioned } from '#lib/core/api-guide/version.ts';
import { PLANS_OPEN } from '#lib/core/payments/plans.ts';
import { OPEN_GAMES_API } from '#lib/core/sync/open-games-feed.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

/**
 * The FAQ's questions and answers (Trevor, 2026-12-22), their words in i18n/messages/en/faq.ts.
 * A button is named by its own label, so a renamed button is renamed here too. Privacy, safety,
 * ages and price stay on the pages that own them (Privacy, Terms, Support); the page links there.
 */
export interface Question {
	question: string;
	answer: string;
	/** The speeds each video size needs, as a table under the answer. */
	speeds?: true;
	/** A page with more, as a button under the answer. */
	more?: { label: string; icon: IconSlot; path: '/extensions/obs-studio' | '/developer-api' };
}

export interface QuestionGroup {
	title: string;
	questions: readonly Question[];
}

/** Where a question is on the FAQ page, for a link to it (`/faq#…`). */
export const faqAnchor = (question: string): string =>
	encodeURIComponent(question.toLowerCase().replace(/[\s/?.,’'"“”]+/g, '-'));

export function faqGroups(): readonly QuestionGroup[] {
	return [
		{
			title: t('faq.start'),
			questions: [
				{ question: t('faq.account'), answer: t('faq.account.answer') },
				{
					question: t('faq.phones'),
					answer: t('faq.phones.answer')
				},
				{
					question: t('faq.host'),
					answer: t('faq.host.answer', { mark: t('modes.game.noStoryteller') })
				},
				{
					question: t('faq.online'),
					answer: t('faq.online.answer', { createRoom: t('shell.createRoom') })
				},
				{
					question: t('faq.ownCall'),
					answer: t('faq.ownCall.answer', {
						app: BRAND.shortName,
						downloads: t('shell.navDownloads'),
						servers: t('voice.where.title'),
						offer: t('voice.servers.offer')
					})
				},
				{
					question: t('faq.sharpVideo'),
					answer: t('faq.sharpVideo.answer', { quality: t('voice.quality.title') })
				},
				{ question: t('faq.speed'), answer: t('faq.speed.answer'), speeds: true },
				{
					question: t('faq.otherSites'),
					answer: t('faq.otherSites.answer', {
						address: `${SITE_URL}${versioned(OPEN_GAMES_API)}`,
						join: t('shell.navJoinGame'),
						public: t('room.tabPublic')
					}),
					more: { label: t('developers.title'), icon: 'api', path: '/developer-api' }
				}
			]
		},
		{
			title: t('faq.during'),
			questions: [
				{ question: t('faq.closed'), answer: t('faq.closed.answer') },
				{
					question: t('faq.takeOver'),
					answer: t('faq.takeOver.answer', {
						players: t('room.players.title'),
						handOver: t('room.handOver')
					})
				},
				{ question: t('faq.offline'), answer: t('faq.offline.answer') },
				{
					question: t('faq.stream'),
					answer: t('faq.stream.answer', {
						streaming: t('stream.switch'),
						settings: t('voice.call.roomSettings'),
						stream: t('stream.this')
					}),
					more: { label: t('obs.title'), icon: 'stream', path: '/extensions/obs-studio' }
				}
			]
		},
		{
			title: t('faq.device'),
			questions: [
				{
					question: t('faq.install'),
					answer: t('faq.install.answer', { install: t('shell.installApp') })
				},
				{ question: t('faq.kept'), answer: t('faq.kept.answer') }
			]
		},
		{
			title: t('faq.made'),
			questions: [
				{ question: t('faq.ai'), answer: t('faq.ai.answer') },
				// The Helper comes with Pro, so nobody but admins has it until Pro opens.
				...(PLANS_OPEN ? [{ question: t('faq.aiHelper'), answer: t('faq.aiHelper.answer') }] : [])
			]
		}
	];
}
