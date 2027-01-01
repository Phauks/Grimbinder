/** The Events page's list: everyone's, and what waits for a check when some of it is ours to see. */
import {
	EVENTS_ADD_API,
	EVENTS_API,
	EVENTS_APPROVE_API,
	EVENTS_REMOVE_API,
	type AddEvent,
	type AppEvent,
	type EventsAnswer,
	type SavedEvent,
	type SaveEvent,
	type WaitingEvent
} from '#lib/core/events/events.ts';
import { call } from '#lib/features/account/account-api.ts';
import { SLOW_FETCH_TIMEOUT_MS } from '#lib/ui/fetch.ts';

export type ListedEvent = AppEvent | WaitingEvent;
export const isWaiting = (event: ListedEvent): event is WaitingEvent => !('checked' in event);

class Events {
	private answer = $state.raw<EventsAnswer>();
	failed = $state(false);
	private asked = 0;

	readonly loaded = $derived(this.answer !== undefined);
	readonly list = $derived(this.answer?.events ?? []);
	readonly waiting = $derived(this.answer?.waiting ?? []);

	find(id: string | undefined): ListedEvent | undefined {
		return [...this.waiting, ...this.list].find((event) => event.id === id);
	}

	async load(): Promise<void> {
		const asked = ++this.asked;
		try {
			const answer = await call<EventsAnswer>(EVENTS_API);
			if (asked === this.asked) this.show(answer);
		} catch {
			if (asked === this.asked) this.failed = !this.answer;
		}
	}

	private show(answer: EventsAnswer): void {
		this.answer = answer;
		this.failed = false;
	}

	/** Each of these does it, or throws what went wrong. */
	async save(event: SaveEvent): Promise<string> {
		this.asked++;
		// Its pictures go with it.
		const done = await call<SavedEvent>(EVENTS_API, 'POST', event, {}, SLOW_FETCH_TIMEOUT_MS);
		this.show(done);
		return done.saved;
	}
	add(event: WaitingEvent): Promise<void> {
		return this.post(EVENTS_ADD_API, event);
	}
	/** Says yes to what an admin changed, which posts it. */
	approve(event: WaitingEvent): Promise<void> {
		return this.post(EVENTS_APPROVE_API, event);
	}
	private async post(api: string, { id, saved }: WaitingEvent): Promise<void> {
		this.asked++;
		try {
			this.show(await call<EventsAnswer>(api, 'POST', { id, saved } satisfies AddEvent));
		} catch (e) {
			// It may have been changed since: what it says now is there to look at.
			void this.load();
			throw e;
		}
	}
	async remove(id: string): Promise<void> {
		this.asked++;
		this.show(await call<EventsAnswer>(EVENTS_REMOVE_API, 'POST', { id }));
	}
}

export const events = new Events();
