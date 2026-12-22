import { FromServerPacket } from "../FromServerPacket";

export const CITY_SERVICE_OUTCOMES = {
	DOCTOR: "doctor",
	DEBT_REPAID: "debtRepaid",
	VEIL_SET: "veilSet",
	ENCHANTED: "enchanted",
	OFFER_CHANGED: "offerChanged",
	INVENTORY_FULL: "inventoryFull"
} as const;

export type CityServiceOutcome =
	| {
		type: typeof CITY_SERVICE_OUTCOMES.DOCTOR; health: number; moneySpent: number; curedAffectionId?: string;
	}

	// `debt` is what is left to repay, 0 once settled
	| {
		type: typeof CITY_SERVICE_OUTCOMES.DEBT_REPAID; repaid: number; debt: number;
	}
	| {
		type: typeof CITY_SERVICE_OUTCOMES.VEIL_SET; price: number;
	}
	| {
		type: typeof CITY_SERVICE_OUTCOMES.ENCHANTED; enchantmentId: string; enchantmentType: string;
	}

	// Nothing was spent: what was offered no longer matches the state of the game, or there is no room for it
	| { type: typeof CITY_SERVICE_OUTCOMES.OFFER_CHANGED | typeof CITY_SERVICE_OUTCOMES.INVENTORY_FULL };

/** What a service of the city answered, for those without a result of their own. */
export class CityServiceRes extends FromServerPacket {
	public static readonly wireName = "CityServiceRes";

	outcome!: CityServiceOutcome;
}
