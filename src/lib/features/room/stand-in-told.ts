import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
import { Told } from '#lib/features/voice-channels/told.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { offerToast } from '#lib/ui/primitives/toaster.ts';

const told = new Told('grim-games:stand-in-told:v1');

/**
 * Tells this device's Storyteller, once, that the players may choose someone to run an online game
 * while they are away, and how to turn it off. Called before the room gets its first copy of the
 * grimoire for them (HostGrimoire).
 */
export function tellStandIn(): void {
	if (told.done) return;
	told.keep();
	// After the effect that calls this: a toast shown inside one ends the update it is part of.
	queueMicrotask(() =>
		offerToast(t('room.standIn.told'), t('room.standIn.turnOff'), () =>
			gameSettings.setDefault({ standIn: false })
		)
	);
}
