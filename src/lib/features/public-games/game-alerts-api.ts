/** The account's game alert (worker/game-alerts.ts, plan M173), and this device's push for it. */
import {
	GAME_ALERTS_API,
	type GameAlert,
	type GameAlertState
} from '#lib/core/sync/game-alerts.ts';
import { call } from '#lib/features/account/account-api.ts';
import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
import { alertPush } from '#lib/features/friends/invite-push.svelte.ts';

/** The alert the account keeps, and whether this device hears of it. */
export async function loadGameAlert(): Promise<{ alert: GameAlert | null; on: boolean }> {
	const [{ alert }] = await Promise.all([
		call<GameAlertState>(GAME_ALERTS_API),
		alertPush.refresh()
	]);
	return { alert, on: alert !== null && alertPush.on };
}

/**
 * Keeps the alert and turns this device's notifications on for it: call it from a press, as the
 * browser asks. False when the browser or the person said no, with nothing kept.
 */
export async function saveGameAlert(alert: GameAlert): Promise<boolean> {
	const was = alertPush.on;
	if (!was && !(await alertPush.turnOn())) return false;
	try {
		if (await ensureAdult('public-games')) {
			await call(GAME_ALERTS_API, 'PUT', { alert });
			return true;
		}
	} catch (e) {
		if (!was) await alertPush.turnOff();
		throw e;
	}
	if (!was) await alertPush.turnOff();
	return false;
}

/** Turns alerts off: the account's, so its other devices stop too, and this device's push. */
export async function dropGameAlert(): Promise<void> {
	await call(GAME_ALERTS_API, 'PUT', { alert: null });
	if (alertPush.on) await alertPush.turnOff();
}
