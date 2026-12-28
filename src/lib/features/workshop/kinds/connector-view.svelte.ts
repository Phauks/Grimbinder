/**
 * A connector's own button (Trevor, 2026-12-28): Search its scripts, which adds it to the
 * Library if it isn't there and opens Search on its scripts alone.
 */
import { goto } from '$app/navigation';
import { t } from '#lib/i18n/locale.svelte.ts';
import { searchHref } from '#lib/features/workshop/search-kind.ts';
import type { KindView } from './kind-view.ts';

export class ConnectorView implements KindView {
	readonly icon = 'search';
	/** Its Workshop item, once the page has it. */
	#id = $state('');

	label(): string {
		return t('scripts.connectors.search');
	}

	ready(): boolean {
		return this.#id !== '';
	}

	load(id: string): Promise<void> {
		this.#id = id;
		return Promise.resolve();
	}

	async act(ensureAdded: () => Promise<boolean>): Promise<void> {
		if (await ensureAdded()) await goto(searchHref('script', '', this.#id));
	}
}
