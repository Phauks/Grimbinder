/**
 * How this device gets pushes: through its browser, or in our own app (plan M205) through the
 * app, as no web engine an app can use has Web Push. Either way it ends in one Web Push address
 * (core/sync/web-push.ts), so the Worker sends to both alike.
 */
import { APP_NAME } from '#lib/core/brand.ts';
import { APP_PUSH_MARK, parsePushAddress, type PushAddress } from '#lib/core/sync/web-push.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { appCan, askApp, ownApp } from '#lib/ui/own-app.ts';

export interface PushWay {
	/** Whether this device can get pushes at all. */
	offered(): boolean;
	/** As last known: an app says only once `current` was read. */
	permission(): NotificationPermission;
	/** Asks the person, so call it from a press (iOS allows the question only then). */
	ask(): Promise<NotificationPermission>;
	/** The address this device has already. */
	current(): Promise<PushAddress | undefined>;
	/** A new address, for pushes signed with the Worker's key. */
	subscribe(key: string): Promise<PushAddress | undefined>;
	unsubscribe(): Promise<void>;
	/** Tells the person what turning notifications on changes on this device. */
	turnedOn?(): void;
}

const addressOf = (subscription: PushSubscription | null | undefined) =>
	subscription ? parsePushAddress(subscription.toJSON()) : undefined;

const browserPush: PushWay = {
	offered: () =>
		'serviceWorker' in navigator &&
		'PushManager' in window &&
		'Notification' in window &&
		// Windows' web engine has all three, but nothing reaches an app through them.
		!ownApp(),
	permission: () => Notification.permission,
	ask: () => Notification.requestPermission(),
	async current() {
		const registration = await navigator.serviceWorker.getRegistration();
		return addressOf(await registration?.pushManager?.getSubscription());
	},
	async subscribe(key) {
		const registration = await navigator.serviceWorker.ready;
		return addressOf(
			await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
		);
	},
	async unsubscribe() {
		const registration = await navigator.serviceWorker.getRegistration();
		await (await registration?.pushManager.getSubscription())?.unsubscribe();
	}
};

/** What the app says of its notifications (programs/app/native). */
interface AppPushState {
	permission: NotificationPermission;
	/** Without `keys` on a computer, whose address is our own Worker's (worker/app-line.ts). */
	address?: Pick<PushAddress, 'endpoint'> & Partial<PushAddress>;
}

let appPermission: NotificationPermission = 'default';

function appAddress({ permission, address }: AppPushState): PushAddress | undefined {
	appPermission = permission;
	return parsePushAddress(
		address && { ...address, endpoint: `${address.endpoint}${APP_PUSH_MARK}` }
	);
}

const ownAppPush: PushWay = {
	offered: () => true,
	permission: () => appPermission,
	async ask() {
		appAddress((await askApp('push_ask')) as AppPushState);
		return appPermission;
	},
	current: async () => appAddress((await askApp('push_state')) as AppPushState),
	subscribe: async (key) => appAddress((await askApp('push_on', { key })) as AppPushState),
	unsubscribe: async () => void (await askApp('push_off')),
	turnedOn() {
		// Linux's app ends with its window (programs/app/src/background.rs).
		if (['windows', 'macos'].includes(ownApp()!.system)) toast(t('messages.push.staysOn'));
	}
};

export const pushWay = (): PushWay => (appCan('push') ? ownAppPush : browserPush);

/** In Streamer mode the app's notifications say neither who nor what they are about. */
export function tellAppStreaming(on: boolean): void {
	if (!appCan('push')) return;
	const words = on ? { title: APP_NAME, body: t('messages.push.streaming') } : {};
	void askApp('push_words', words).catch(() => {});
}
