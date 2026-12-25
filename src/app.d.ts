// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
/// <reference types="unplugin-icons/types/svelte" />
declare global {
	/** Injected by Vite at build time from build-info.ts. */
	const __BUILD_INFO__: import('#lib/build-info.ts').BuildInfo;
	/** Injected by Vite at build time from build-info.ts: every merged change, for the Changelog. */
	const __CHANGE_HISTORY__: import('#lib/features/about/changelog.ts').ChangeHistory;

	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		interface PageState {
			/** The board's extra history entry, so Back asks before leaving a game. */
			inGame?: boolean;
			/** The locked draw's extra history entry, so a back swipe previews only the draw. */
			drawLocked?: boolean;
			/** The grimoire was opened with a typed Grim view password, not the link. */
			password?: boolean;
			/** The Room was opened by Back from a game chosen in it, so New game is open over it. */
			back?: boolean;
			/** The sign-in page is up over this one (sign-in-page.ts). */
			signIn?: import('#lib/features/account/sign-in-page.ts').SignInAsk;
		}
		// interface Platform {}
	}
}

export {};
