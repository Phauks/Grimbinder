/**
 * The parts of Twitch's helper the panel uses, which its first script adds to the page
 * (https://dev.twitch.tv/docs/extensions/reference/).
 */
interface TwitchContext {
	theme?: 'light' | 'dark';
}

interface TwitchExtension {
	onAuthorized(callback: (auth: { channelId: string }) => void): void;
	onContext(callback: (context: TwitchContext) => void): void;
	listen(
		target: 'broadcast',
		callback: (target: string, contentType: string, message: string) => void
	): void;
	send(target: 'broadcast', contentType: string, message: string): void;
	configuration: {
		broadcaster?: { version: string; content: string };
		onChanged(callback: () => void): void;
		set(segment: 'broadcaster', version: string, content: string): void;
	};
}

declare global {
	interface Window {
		Twitch?: { ext: TwitchExtension };
	}
}

/** Absent when the page is opened anywhere but on Twitch. */
export const twitchExt = window.Twitch?.ext;

/** Follows the reader's light or dark look on Twitch. */
export function followTheme(): void {
	twitchExt?.onContext(({ theme }) => {
		if (theme) document.documentElement.dataset.theme = theme;
	});
}
