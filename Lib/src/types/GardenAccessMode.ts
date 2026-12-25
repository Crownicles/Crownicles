export const GardenAccessMode = {
	FULL: "full",

	// Away from home with the remote harvest talisman: harvest only
	READ_ONLY: "readOnly",

	// Out of action (asleep, jailed): look at the garden, nothing more
	VIEW_ONLY: "viewOnly"
} as const;

export type GardenAccessMode = typeof GardenAccessMode[keyof typeof GardenAccessMode];
