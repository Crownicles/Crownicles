import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import { Effect } from "../../../../Lib/src/types/Effect";
import {
	AFFECTION_BLOCKING_FLAGS, BLOCKABLE_ACTIONS
} from "../../../../Lib/src/constants/AlterationBlockingConstants";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { RequirementEffectPacket } from "../../../../Lib/src/packets/commands/requirements/RequirementEffectPacket";
import {
	ReactionCollectorApartmentBuyReaction,
	ReactionCollectorApartmentClaimRentReaction,
	ReactionCollectorCityBuyHomeReaction,
	ReactionCollectorCityMoveHomeReaction,
	ReactionCollectorCityUpgradeHomeReaction,
	ReactionCollectorGuildDomainNotaryReaction,
	ReactionCollectorInnRoomReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import {
	buildCityAlterationData, findCityClosingAlteration, refuseCityReaction
} from "../../../src/core/alterations/CityAlterations";
import {
	buildPlayer, PlayerValues
} from "../database/models/PlayerRowFixture";

// The sheet asks where to find the cooked remedies, which reads the inventory and the recipes: none known here
vi.mock("../../../src/core/alterations/CookedRemedies", async importOriginal => ({
	...await importOriginal<typeof import("../../../src/core/alterations/CookedRemedies")>(),
	getCookedRemedyLocation: vi.fn((_player: unknown, remedy: string) => Promise.resolve({
		remedy, potionId: 0, availability: "recipeUnknown"
	}))
}));

const NOW = Date.UTC(2026, 10, 21, 12);
const HOUR_MS = 60 * 60 * 1000;
const DATE = new Date(NOW);

function activity(effect: Effect): PlayerValues {
	return {
		effectId: effect.id,
		effectDuration: 120,
		effectEndDate: new Date(NOW + HOUR_MS)
	};
}

function affection(effect: Effect): PlayerValues {
	return {
		affectionId: effect.id,
		affectionStartDate: new Date(NOW - HOUR_MS),
		affectionEndDate: new Date(NOW + HOUR_MS),
		affectionLastsUntilTrigger: false
	};
}

const NOTARY_PURCHASES = [
	ReactionCollectorCityBuyHomeReaction,
	ReactionCollectorCityUpgradeHomeReaction,
	ReactionCollectorCityMoveHomeReaction,
	ReactionCollectorApartmentBuyReaction,
	ReactionCollectorGuildDomainNotaryReaction
];

describe("The alterations in the city", () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	describe("findCityClosingAlteration", () => {
		it("opens the city without alteration", () => {
			expect(findCityClosingAlteration(buildPlayer(), DATE)).toBeNull();
		});

		it.each([
			Effect.HURT,
			Effect.DRUNK,
			Effect.SCARED,
			Effect.LOST
		])("leaves the city open during the affection %s", effect => {
			expect(findCityClosingAlteration(buildPlayer(affection(effect)), DATE)).toBeNull();
		});

		it.each([
			Effect.SLEEPING,
			Effect.JAILED,
			Effect.OCCUPIED,
			Effect.WORKING,
			Effect.FISHED,
			Effect.FEET_HURT
		])("closes the city during the activity %s", effect => {
			expect(findCityClosingAlteration(buildPlayer({
				...activity(effect),
				...affection(Effect.HURT)
			}), DATE)).toBe(effect);
		});

		it("keeps the city closed to a dead player", () => {
			expect(findCityClosingAlteration(buildPlayer(activity(Effect.DEAD)), DATE)).toBe(Effect.DEAD);
		});
	});

	describe("buildCityAlterationData", () => {
		it("tells nothing without an affection", async () => {
			expect(await buildCityAlterationData(buildPlayer(), DATE)).toEqual({});
		});

		it("gives the sheet of the affection, without refusal when the notary still signs", async () => {
			const data = await buildCityAlterationData(buildPlayer(affection(Effect.HURT)), DATE);

			expect(data.affectionSheet?.affectionId).toBe(Effect.HURT.id);
			expect(data).not.toHaveProperty("notaryPurchaseRefusal");
		});

		it("tells the notary refuses the purchases of a drunk player", async () => {
			expect(await buildCityAlterationData(buildPlayer(affection(Effect.DRUNK)), DATE)).toEqual({
				affectionSheet: expect.objectContaining({ affectionId: Effect.DRUNK.id }),
				notaryPurchaseRefusal: {
					affectionId: Effect.DRUNK.id,
					refusal: {
						flag: AFFECTION_BLOCKING_FLAGS.IMPAIRED_JUDGEMENT,
						action: BLOCKABLE_ACTIONS.NOTARY_PURCHASE
					}
				}
			});
		});
	});

	describe("refuseCityReaction", () => {
		async function refuses(values: PlayerValues, reactionType: string): Promise<CrowniclesPacket[] | false> {
			const response: CrowniclesPacket[] = [];
			return await refuseCityReaction(buildPlayer(values), reactionType, response) ? response : false;
		}

		it.each(NOTARY_PURCHASES)("refuses the purchase %s to a drunk player, telling why", async reaction => {
			const response = await refuses(affection(Effect.DRUNK), reaction.name);

			expect(response).toHaveLength(1);
			expect((response as CrowniclesPacket[])[0]).toBeInstanceOf(RequirementEffectPacket);
			expect((response as RequirementEffectPacket[])[0].affectionRefusal?.action).toBe(BLOCKABLE_ACTIONS.NOTARY_PURCHASE);
		});

		it.each(NOTARY_PURCHASES)("lets a sober player make the purchase %s", async reaction => {
			expect(await refuses(affection(Effect.HURT), reaction.name)).toBe(false);
		});

		it("lets a drunk player claim a rent and take a room", async () => {
			expect(await refuses(affection(Effect.DRUNK), ReactionCollectorApartmentClaimRentReaction.name)).toBe(false);
			expect(await refuses(affection(Effect.DRUNK), ReactionCollectorInnRoomReaction.name)).toBe(false);
		});
	});
});
