import type { LaurelLayerKind } from '#lib/core/frames/index.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

/** The icon each kind of layer has in the builder. */
export const KIND_ICONS: Readonly<Record<LaurelLayerKind, IconSlot>> = {
	band: 'layerBand',
	ring: 'layerRing',
	piece: 'layerPiece',
	wreath: 'laurel'
};
