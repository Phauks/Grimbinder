/**
 * A store the menu counts from, such as the account's messages. Every page has the menu, so the
 * store itself loads only once someone is signed in, which keeps it out of what a page downloads
 * before it opens (scripts/check-load-size.ts).
 */
import { account } from './account.svelte.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';

export function signedInStore<T>(load: () => Promise<T>): { readonly current: T | undefined } {
	let store = $state.raw<T>();
	let asked = false;
	function start(): void {
		if (asked || !account.user) return;
		asked = true;
		load().then(
			(loaded) => (store = loaded),
			(e: unknown) => {
				asked = false;
				reportError(e, { area: 'friends', notify: false });
			}
		);
	}
	account.onChange(start);
	start();
	return {
		get current() {
			return store;
		}
	};
}
