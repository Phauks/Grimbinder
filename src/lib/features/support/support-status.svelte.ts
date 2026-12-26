import type { CreditsNameStatus } from '#lib/core/payments/payments-api.ts';
import type { PlanMark } from '#lib/core/profile/plan-mark.ts';
import { payments } from '#lib/features/plans/payments-client.ts';
import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';

/** What this account may show for supporting the app: its name on Credits, and its mark. */
class SupportStatus {
	current = $state.raw<CreditsNameStatus>();

	/** The mark as others see it now: none until its owner asks for it to be shown. */
	get shownMark(): PlanMark | undefined {
		return playerSettings.current.showMark ? this.current?.mark : undefined;
	}

	/** Left as it was when payments can't be reached. */
	async load(): Promise<void> {
		this.current = (await payments.creditsName().catch(() => undefined)) ?? this.current;
	}
}

export const supportStatus = new SupportStatus();
