/**
 * What Take a Photo and Choose a Photo accept: images only, the same on every device. Take
 * a Photo adds `capture`, so a phone opens its camera; Choose a Photo has none, so a phone
 * opens its photo picker (Trevor, 2026-11-06: "take a photo means take a photo", picked three
 * buttons). A PDF goes through Import's Upload File or a drop (Trevor accepted that trade,
 * 2026-11-05). A PDF picked anyway, through a computer's "All files", is still read.
 */
export const PHOTO_ACCEPT = 'image/*';
