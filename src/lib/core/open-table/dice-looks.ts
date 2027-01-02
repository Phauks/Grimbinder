/** What a person's dice are made of (plan M249), in the order Theme shows them. */
export const DICE_LOOKS = ['plain', 'resin', 'marble', 'wood', 'metal', 'ivory'] as const;
export type DiceLook = (typeof DICE_LOOKS)[number];

export const isDiceLook = (raw: unknown): raw is DiceLook =>
	(DICE_LOOKS as readonly unknown[]).includes(raw);
