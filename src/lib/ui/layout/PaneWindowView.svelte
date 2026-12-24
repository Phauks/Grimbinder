<script lang="ts">
	import { getAllContexts, mount, unmount, type Snippet } from 'svelte';
	import { copyFrom } from '#lib/ui/clipboard.ts';
	import PaneWindowBody from './PaneWindowBody.svelte';
	import type { PaneWindow } from './pane-window.svelte.ts';

	/**
	 * Draws a game's pane into its own window (PaneWindow) for as long as this is on the page.
	 * The window starts empty, so it takes this page's styles and theme and follows them. What is
	 * pressed there acts here: a link to another screen of the app opens on the board's window,
	 * and keys the pane doesn't use (Escape for a dialog over the board, the Talk key) reach it.
	 */
	interface Props {
		own: PaneWindow;
		/** The window's title. */
		title: string;
		pane: Snippet;
	}

	let { own, title, pane }: Props = $props();
	const contexts = getAllContexts();

	/** How often it is checked whether the person closed the window, in ms: no event says so. */
	const CLOSED_CHECK = 300;
	/** The longest the pane waits for its styles, in ms. */
	const STYLES_WAIT = 2000;
	const OPEN_LAYER =
		'dialog[open], [data-state="open"]:is([role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"])';

	/**
	 * A window has its own `Element`, `Node` and the rest, so `instanceof` here would say no to
	 * what is in it, in our code and in the libraries'. Its classes are made kinds of the page's.
	 */
	function shareClasses(from: Window): void {
		const theirs = from as unknown as Record<string, { prototype?: object } | undefined>;
		const ours = window as unknown as typeof theirs;
		for (const name of Object.getOwnPropertyNames(from)) {
			if (
				!/^(Node|Text|Comment|(Mouse|Keyboard|Pointer|Input|Focus)?Event|(\w*)Element)$/.test(name)
			)
				continue;
			const own = theirs[name]?.prototype;
			const page = ours[name]?.prototype;
			if (own && page && own !== page) Object.setPrototypeOf(own, page);
		}
	}

	/** Keeps the window's `<html>` and stylesheets as the page's are; says when styles are in. */
	function followLooks(doc: Document): { ready: Promise<unknown>; stop: () => void } {
		const from = document.documentElement;
		const to = doc.documentElement;
		const copyRoot = () => {
			for (const { name } of [...to.attributes])
				if (!from.hasAttribute(name)) to.removeAttribute(name);
			for (const { name, value } of [...from.attributes]) to.setAttribute(name, value);
		};
		// Not reactive state: only the observer below reads it.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const copies = new Map<Element, HTMLElement>();
		const loads: Promise<unknown>[] = [];
		const copyStyles = () => {
			const now = new Set(document.querySelectorAll('link[rel="stylesheet"], style'));
			for (const [source, copy] of copies)
				if (!now.has(source)) {
					copy.remove();
					copies.delete(source);
				}
			for (const source of now) {
				if (copies.has(source)) continue;
				const copy = doc.importNode(source, true) as HTMLElement;
				if (source instanceof HTMLLinkElement) {
					copy.setAttribute('href', source.href);
					loads.push(
						new Promise((done) => {
							copy.addEventListener('load', done);
							copy.addEventListener('error', done);
						})
					);
				}
				copies.set(source, copy);
				doc.head.append(copy);
			}
		};
		copyRoot();
		copyStyles();
		const roots = new MutationObserver(copyRoot);
		roots.observe(from, { attributes: true });
		const styles = new MutationObserver(copyStyles);
		styles.observe(document.head, { childList: true });
		return {
			ready: Promise.race([
				Promise.all(loads),
				new Promise((done) => setTimeout(done, STYLES_WAIT))
			]),
			stop: () => {
				roots.disconnect();
				styles.disconnect();
			}
		};
	}

	/** What the window leaves to the page it came from. */
	function sendBack(from: Window): void {
		/** A link of the app's own follows the app's router here; the window has none. */
		from.document.addEventListener('click', (event) => {
			const link = (event.target as Element | null)?.closest?.('a[href]');
			if (!(link instanceof HTMLAnchorElement) || event.defaultPrevented) return;
			if (link.target || link.download || link.origin !== location.origin) return;
			event.preventDefault();
			const here = document.createElement('a');
			here.href = link.href;
			document.body.append(here);
			here.click();
			here.remove();
		});
		// A layer open in the window takes its own Escape, seen before that closes it.
		let layered = false;
		from.addEventListener(
			'keydown',
			() => (layered = !!from.document.querySelector(OPEN_LAYER)),
			true
		);
		const key = (event: KeyboardEvent) => {
			const field = (event.target as Element | null)?.closest?.(
				'input, textarea, select, [contenteditable="true"]'
			);
			if (event.defaultPrevented || layered || (field && event.type === 'keydown')) return;
			const { key, code, repeat, ctrlKey, shiftKey, altKey, metaKey } = event;
			const again = new KeyboardEvent(event.type, {
				...{ key, code, repeat, ctrlKey, shiftKey, altKey, metaKey },
				bubbles: true,
				cancelable: true
			});
			if (!document.body.dispatchEvent(again)) event.preventDefault();
		};
		from.addEventListener('keydown', key);
		from.addEventListener('keyup', key);
		// A held Talk key is let go of when the window loses the keyboard, as the page's is.
		from.addEventListener('blur', () => window.dispatchEvent(new Event('blur')));
	}

	$effect(() => {
		const target = own.window;
		if (!target) return;
		const doc = target.document;
		shareClasses(target);
		doc.title = title;
		const looks = followLooks(doc);
		sendBack(target);
		let app: ReturnType<typeof mount> | undefined;
		let gone = false;
		void looks.ready.then(() => {
			if (gone || target.closed) return;
			app = mount(PaneWindowBody, {
				target: doc.body,
				props: { doc, own, children: pane },
				context: contexts
			});
		});
		const stopCopying = copyFrom(target);
		const leave = () => own.close();
		window.addEventListener('pagehide', leave);
		const watch = setInterval(() => {
			if (target.closed) own.close();
		}, CLOSED_CHECK);
		return () => {
			gone = true;
			clearInterval(watch);
			window.removeEventListener('pagehide', leave);
			looks.stop();
			stopCopying();
			if (app) void unmount(app);
			// Leaving the game's screen closes its window; the pane is there to come back to.
			own.close();
		};
	});
</script>
