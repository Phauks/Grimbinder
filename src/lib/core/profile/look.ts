/**
 * How an account looks outside games (Trevor, 2026-12-22: "As in the mockups"): the picture,
 * laurel, tag-line and details of its Profile, which its friends see, and anyone who opens its
 * profile page once it says so. Its pronouns are part of it only once it shares them past its
 * games. Read from the Profile the account keeps, so a change or a cleared field shows at once.
 */
import { parseAvatarId, type AvatarId } from '../avatars/index.ts';
import { parseFrameId, type FrameId } from '../frames/index.ts';
import { parseLinks, type ProfileLink } from './links.ts';
import {
	parseDetails,
	parsePronouns,
	parseTagline,
	type ProfileDetail,
	type ProfileWords
} from './index.ts';

export interface ProfileLook extends Pick<ProfileWords, 'pronouns' | 'tagline' | 'details'> {
	avatar?: AvatarId;
	frame?: FrameId;
	/** The link its picture is at; initials when absent. */
	picture?: string;
	/** Its pages on other sites: its friends', and everyone's only once it is open and 18 or over. */
	links?: ProfileLink[];
}

/** A Profile's look and who may see it. */
export interface SharedLook {
	look: Omit<ProfileLook, 'links'>;
	/**
	 * Apart from the look, because opening the page isn't enough to show them to everyone
	 * (Trevor, 2026-12-23: "18 or over").
	 */
	links?: ProfileLink[];
	/** Anyone who opens the profile page sees it, not only friends. */
	everyone: boolean;
}

/** The look in a Profile as the account keeps it (features/player/player-settings.svelte.ts). */
export function readSharedLook(profile: unknown): SharedLook {
	const raw = (typeof profile === 'object' && profile !== null ? profile : {}) as Record<
		string,
		unknown
	>;
	const avatar = parseAvatarId(raw.avatar);
	const frame = parseFrameId(raw.frame);
	const pronouns = raw.sharePronouns === true ? parsePronouns(raw.pronouns) : undefined;
	const tagline = parseTagline(raw.flavour);
	const links = parseLinks(raw.links);
	const details: ProfileDetail[] | undefined = parseDetails(raw.details);
	return {
		look: {
			...(avatar ? { avatar } : {}),
			...(frame ? { frame } : {}),
			...(pronouns ? { pronouns } : {}),
			...(tagline ? { tagline } : {}),
			...(details ? { details } : {})
		},
		...(links ? { links } : {}),
		everyone: raw.publicProfile === true
	};
}
