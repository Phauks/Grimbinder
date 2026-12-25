/**
 * What the + beside a chat's field sends (Trevor picked the mockup, 2026-12-22): an invite to the
 * game this device is storytelling, a script, or a Workshop item; and where a card in the chat
 * goes. The pickers (CardPickers.svelte), and what this needs of the rest of the app (cards.ts),
 * download when first used.
 */
import type { ChatLine } from '#lib/core/sync/chat-lines.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { MenuEntry } from '#lib/ui/primitives/Menu.svelte';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { inviteOver, type NewCard } from '#lib/core/protocol/messages/cards-protocol.ts';
import { messages } from './messages.svelte.ts';

const tools = () => import('./cards.ts');

export class ChatCards {
	pickingScript = $state(false);
	pickingItem = $state(false);
	/** Invites that turned out to be over, by chat and line. */
	#over = $state<string[]>([]);

	/** `chat`: the open chat or channel. */
	constructor(
		private readonly chat: () => string | undefined,
		private readonly failed: (e: unknown) => void
	) {}

	get items(): MenuEntry[] {
		return [
			{
				value: 'invite',
				label: t('messages.card.invite'),
				icon: 'join',
				onSelect: () => void this.send(async () => (await tools()).inviteCard())
			},
			{
				value: 'script',
				label: t('messages.card.script'),
				icon: 'script',
				onSelect: () => (this.pickingScript = true)
			},
			{
				value: 'workshop',
				label: t('messages.card.workshop'),
				icon: 'publish',
				onSelect: () => (this.pickingItem = true)
			}
		];
	}

	#key = (line: ChatLine) => `${this.chat()} ${line.id}`;

	/** An invite of your own, or to a game that is over, leads nowhere. */
	isOver(line: ChatLine): boolean {
		return (
			line.card === 'invite' &&
			(line.from === account.user?.id ||
				inviteOver(line.at, Date.now()) ||
				this.#over.includes(this.#key(line)))
		);
	}

	sendScript(choice: string): void {
		void this.send(async () => (await tools()).scriptCard(choice));
	}

	async send(make: () => Promise<NewCard | undefined>): Promise<void> {
		const chat = this.chat();
		if (!chat) return;
		try {
			const card = await make();
			if (card) await messages.sendCard(chat, card);
			else toast(t('messages.card.noGame'));
		} catch (e) {
			this.failed(e);
		}
	}

	async follow(line: ChatLine): Promise<void> {
		const chat = this.chat();
		if (!chat) return;
		const key = this.#key(line);
		try {
			const [{ followCard }, card] = await Promise.all([tools(), messages.openCard(chat, line.id)]);
			if (await followCard(card)) return;
			this.#over = [...this.#over, key];
			toast(t('messages.card.over'));
		} catch (e) {
			this.failed(e);
		}
	}
}
