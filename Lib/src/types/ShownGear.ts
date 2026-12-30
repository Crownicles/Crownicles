/**
 * What the weapon of a player looks like in a text
 */
export const WEAPON_LOOKS = {
	BARE_HANDS: "bareHands",
	BLADE: "blade",
	BLUNT: "blunt",
	RANGED: "ranged",

	// A banana, a bouquet, the power of love
	ODD: "odd"
} as const;

export type WeaponLook = typeof WEAPON_LOOKS[keyof typeof WEAPON_LOOKS];

/**
 * What protects a player looks like in a text: the armor slot also holds shields, clothes and odd objects
 */
export const ARMOR_LOOKS = {
	SHIELD: "shield",
	HEAVY_ARMOR: "heavyArmor",
	CLOTHES: "clothes",
	NONE: "none",
	ODD: "odd"
} as const;

export type ArmorLook = typeof ARMOR_LOOKS[keyof typeof ARMOR_LOOKS];

/**
 * The equipment of a player as the texts tell it, so that nobody draws a sword they do not have
 */
export type ShownGear = {
	weapon: WeaponLook;
	armor: ArmorLook;
};
