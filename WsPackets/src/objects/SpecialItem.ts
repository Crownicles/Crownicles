export const SPECIAL_ITEMS = { TELESCOPE: "telescope" } as const;
export type SpecialItemId = typeof SPECIAL_ITEMS[keyof typeof SPECIAL_ITEMS];
