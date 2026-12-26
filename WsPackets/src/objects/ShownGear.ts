/** What the weapon of the player looks like in a story. */
export const WEAPON_LOOKS = {
	BARE_HANDS: "bareHands",
	BLADE: "blade",
	BLUNT: "blunt",
	RANGED: "ranged",
	ODD: "odd"
} as const;

export type WeaponLook = typeof WEAPON_LOOKS[keyof typeof WEAPON_LOOKS];

/** What protects the player looks like in a story. */
export const ARMOR_LOOKS = {
	SHIELD: "shield",
	HEAVY_ARMOR: "heavyArmor",
	CLOTHES: "clothes",
	NONE: "none",
	ODD: "odd"
} as const;

export type ArmorLook = typeof ARMOR_LOOKS[keyof typeof ARMOR_LOOKS];

/** The equipment of the player as the stories tell it, so that nobody draws a sword they do not have. */
export type ShownGear = {
	weapon: WeaponLook;
	armor: ArmorLook;
};
