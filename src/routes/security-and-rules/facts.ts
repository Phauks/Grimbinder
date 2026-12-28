import { resolve } from '$app/paths';
import { AGES } from '#lib/core/ages.ts';
import type { Fact } from '#lib/ui/layout/FactList.svelte';

/**
 * What the Security and rules page says (Trevor, 2026-12-22: option A, "everything on the
 * page"). Only what is true and was checked on `CHECKED`: the date moves when someone checks
 * every line again, and a change that makes a line untrue changes the line with it. The page
 * never says "compliant" or "certified", and known open problems are never described here.
 */
export const CHECKED = '2026-12-23';

export const PROTECTS: readonly Fact[] = [
	{
		icon: 'hide',
		name: 'Secrets stay secret',
		text: "The server sends each player's device only what that seat may know. The one exception is an imported table's own scripts: while they run, the host's device is sent every hidden card, and the table says so. The grimoire reaches a player's device only when the Storyteller turns on Grim view."
	},
	{
		icon: 'lock',
		name: 'Signing in',
		text: 'An emailed code works once, for 10 minutes. You choose a password when you make an account, and we never keep the password itself, only a scrambled form for checking it. One that leaked from another site is refused. Changing your email or password, or deleting your account, asks you to confirm it’s you. Everyone signs in again after a year, and Account can sign out your other devices.'
	},
	{
		icon: 'protected',
		name: 'Encrypted connections',
		text: 'Everything between your device and this site is encrypted. If you open a page without encryption, we send you to the encrypted address instead.'
	},
	{
		icon: 'script',
		name: 'Shared files are checked',
		text: "Workshop items are read as plain data, and checked when published and again before they reach your Library. Only a background can hold code, to draw itself: we check every word of it, and it can only work out colours. It can't reach your data."
	},
	{
		icon: 'mic',
		name: 'Calls and chat',
		text: "Voice and video are encrypted between you and Cloudflare, which passes them on to the people in your call. That isn't end-to-end encryption. If the call runs on someone's own computer, your device locks it first and our server gives the keys only to the people allowed to hear or see you, or to a stream you said yes to, so that computer can't. It does see your internet address unless you hide it, and who is talking with whom. We record a person's voice or camera only if they turn it on for that game. Of room chat we keep only Town's, until the game ends, so people who lose their connection can catch up. A slow game keeps all its chat, private messages too, until a week after it ends. A person's voice or camera goes on a live stream only if they turn it on for that game. Captions are off until you choose them: the devices of people who hear you then write what you say as text, which never reaches us. Messages to friends and groups are kept for a year. They are encrypted on the way and in storage, but not end to end either. If your room holds its call on Discord instead, Discord's own terms and privacy policy apply there."
	},
	{
		icon: 'check',
		name: 'Tested in the open',
		text: 'Our code is public. Automated tests run on every change before it goes live, and GitHub scans the code for security mistakes and leaked keys.'
	}
];

export const RULES: readonly Fact[] = [
	{
		icon: 'account',
		name: 'GDPR and UK GDPR',
		text: "Europe's and the UK's privacy laws. We use them for everyone, wherever you live: you can download or delete what your account holds, and we say why we use each thing.",
		link: { text: 'Privacy policy', href: resolve('/privacy') }
	},
	{
		icon: 'report',
		name: 'UK Online Safety Act and EU Digital Services Act',
		text: 'Rules for sites where people talk and share. You can report messages, forum posts, profiles, groups, public games and Workshop items. A person decides, and says why when we can reach you.',
		link: { text: 'Terms', href: resolve('/terms') }
	},
	{
		icon: 'cameraOff',
		name: 'US TAKE IT DOWN Act',
		text: 'Intimate pictures or video shared without consent are removed within 48 hours of a valid request.',
		link: { text: 'How to ask', href: resolve('/terms') }
	},
	{
		icon: 'players',
		name: 'Young people',
		text: `You must be ${AGES.account} or over to make an account or join a call, ${AGES['public-games']} or over to list or join a public game, ${AGES['channel-camera']} or over to turn on a camera or share your screen in a group's voice channel or a Workshop item's call, ${AGES['public-rulings']} or over to ask the general public about a ruling or answer them, and ${AGES.forum} or over to use the forum, because you may not know the others there.`,
		link: { text: 'Age requirements', href: resolve('/age-requirements') }
	},
	{
		icon: 'notes',
		name: 'OWASP ASVS, Level 2',
		text: 'A public checklist for the security of apps, from the nonprofit OWASP. It says most apps should aim for Level 2, and so do we. We checked ourselves against it in December 2026, and are working through what we found.'
	},
	{
		icon: 'show',
		name: 'WCAG 2.2, Level AA',
		text: 'The guidelines for making websites usable by everyone, including with a keyboard or a screen reader. An automated check of every page runs before a change goes live. It can only find part of what could be wrong, so tell us with Submit feedback in the menu if something is hard to use.'
	}
];
