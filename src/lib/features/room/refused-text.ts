import { AGES } from '#lib/core/ages.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { RoomPlayer } from './player.svelte.ts';

/** Why this device isn't in the room it asked for, in words. */
export function refusedText(player: RoomPlayer | undefined): string {
	switch (player?.refusedReason) {
		case 'too-old':
			return t('room.tooOld');
		case 'removed':
			return t('room.removedYou');
		case 'turned-away':
			return t('room.waiting.turnedAway');
		case 'sign-in':
			return t('room.signInPublic');
		case 'age':
			return t('room.adultPublic', { age: AGES['public-games'] });
		case 'now-public':
			return t('room.nowPublic', { age: AGES['public-games'] });
		case 'suspended':
			return t('room.suspendedPublic');
		case 'rules':
			return t('room.rulesToAccept');
		case 'recorded':
			return t('room.recordedToAgree');
		case 'slow':
			return t('room.slowToAgree');
		case 'spectators':
			return t('room.noSpectators');
		case 'terms':
			return t('room.termsToAccept');
	}
	return t(player?.status === 'closed' ? 'room.closedByStoryteller' : 'room.closedOrWrong');
}
