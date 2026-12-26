/* eslint-disable svelte/no-navigation-without-resolve -- `hrefFrom` resolves the path; what follows is where the person was, taken from the address */
import { goto, pushState, replaceState } from '$app/navigation';
import { resolve } from '$app/paths';
import { page } from '$app/state';
import type { ResolvedPathname } from '$app/types';
import { overlaysAside } from '#lib/ui/primitives/steps-aside.svelte.ts';
import { account } from './account.svelte.ts';

/**
 * The app's one sign-in page, /sign-in (Trevor, 2026-12-24: "Whenever there is a requirement for
 * a login page, make sure we route to the same page"). Everything that needs an account goes to
 * it and comes back where the person was: something they pressed asks with `ensureSignedIn`, and
 * a page that is no use signed out shows `SignInNeeded`.
 *
 * The page they were on stays loaded underneath (the root layout draws the sign-in page in its
 * place), so a game or call goes on and nothing typed is lost. A page loaded again on /sign-in
 * reads where to go back to from the address's hash, which never reaches the server.
 */
export interface SignInAsk {
	/** What the account is for, in a line. */
	reason?: string;
	/** What went wrong before, such as a sign-in link that didn't work. */
	notice?: string;
	/** Where the person goes back to. */
	from: string;
	/** `over` the page that asked, one step on from it; `instead` of a page that needs an account. */
	place: 'over' | 'instead';
	/** Adding another account: the one in use, which signing in replaces. */
	adding?: string;
}

const PATH = '/sign-in';
/** The sign-in page is the page itself: loaded at its own address, not over another. */
export const atSignIn = (): boolean => page.route.id === PATH;
const here = () => location.pathname + location.search + location.hash;
const hrefFrom = (from: string) => `${resolve(PATH)}#${from}`;

/** The page a loaded /sign-in goes back to: one of the app's own, or Home. */
export function signInFrom(hash: string, origin: string): string {
	const from = hash.slice(1);
	if (!from.startsWith('/')) return '/';
	const url = URL.parse(from, origin);
	if (!url || url.origin !== origin || url.pathname === PATH) return '/';
	return url.pathname + url.search + url.hash;
}

/** How the page under the sign-in page was left. */
let under: { at: string; title: string; scroll: number; pressed: Element | null } | undefined;

/** Just before the sign-in page covers a page, which it then keeps the look of. */
export function signInCovers(from: string): void {
	under ??= {
		at: from,
		title: document.title,
		scroll: window.scrollY,
		pressed: document.activeElement
	};
}

/** The page under it comes back as it was left, unless the person went somewhere else. */
function uncover(): void {
	const was = under;
	under = undefined;
	if (!was || was.at !== here()) return;
	document.title = was.title;
	window.scrollTo(0, was.scroll);
	if (was.pressed instanceof HTMLElement && was.pressed.isConnected)
		was.pressed.focus({ preventScroll: true });
}

/** Answers whoever asked, once the sign-in page has gone. */
let answer: ((signedIn: boolean) => void) | undefined;

function open(ask: Pick<SignInAsk, 'reason' | 'adding'>): Promise<boolean> {
	// Already there: whoever asked first is still waiting.
	if (page.state.signIn || location.pathname === resolve(PATH)) return Promise.resolve(false);
	answer?.(false);
	const asked = new Promise<boolean>((done) => (answer = done));
	const from = here();
	void pushState(hrefFrom(from), {
		...page.state,
		signIn: { ...ask, from, place: 'over' }
	});
	return asked;
}

/**
 * Before something that needs an account: true once the person is signed in and back where they
 * were, false if they went back without signing in.
 */
export async function ensureSignedIn(reason: string): Promise<boolean> {
	await account.checked();
	return account.status === 'signed-in' || open({ reason });
}

/** Signing in to one more account on this device. */
export const addAccount = (reason: string): Promise<boolean> =>
	open({ reason, adding: account.user?.id });

/** The sign-in page in place of a page that needs an account (`SignInNeeded`). */
export function signInInstead(ask: Pick<SignInAsk, 'reason' | 'notice'>): void {
	const from = page.state.signIn?.from ?? here();
	void replaceState(hrefFrom(from), {
		...page.state,
		signIn: { ...ask, from, place: 'instead' }
	});
}

/** The step before this one in this tab's history, where the browser tells. */
function before(): string | null | undefined {
	const history = window.navigation;
	const index = history?.currentEntry?.index;
	return index === undefined ? undefined : history?.entries()[index - 1]?.url;
}

/** Signed in: back to the page that asked, or that the address names. */
export function signInDone(ask: SignInAsk | undefined, from: string): void {
	if (ask?.place === 'instead') {
		const rest = { ...page.state };
		delete rest.signIn;
		void replaceState(from, rest);
	} else if (ask || before() === new URL(from, location.origin).href) history.back();
	else void goto(from as ResolvedPathname, { replaceState: true });
}

/** Back, without signing in: the step before, or Home when the app was opened here. */
export function signInBack(ask: SignInAsk | undefined): void {
	if (ask?.place === 'over' || before()) history.back();
	else void goto(resolve('/'));
}

/** The sign-in page has gone, whichever way. */
export async function signInLeft(signedIn: boolean): Promise<void> {
	uncover();
	const tell = answer;
	answer = undefined;
	await overlaysAside.back();
	tell?.(signedIn);
}
