/** What can surround a travelling player: a small event tells the place it happens in with the texts written for it. */
export const SCENERIES = [
	"forest",
	"desert",
	"mountain",
	"swamp",
	"plains",
	"coast",
	"ruins",
	"settlement"
] as const;
export type Scenery = typeof SCENERIES[number];
