import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import { Effect } from "../../../../Lib/src/types/Effect";
import { ACTIVITY_EXITS } from "../../../../Lib/src/constants/AlterationConstants";
import {
	AFFECTION_BLOCKING_FLAGS, BLOCKABLE_ACTIONS
} from "../../../../Lib/src/constants/AlterationBlockingConstants";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { RequirementEffectPacket } from "../../../../Lib/src/packets/commands/requirements/RequirementEffectPacket";
import { Maps } from "../../../src/core/maps/Maps";
import { calculateTokenCost } from "../../../src/core/report/ReportTravelService";
import { asMilliseconds } from "../../../../Lib/src/utils/TimeUtils";
import * as OnboardingZone from "../../../src/core/onboarding/OnboardingZone";
import * as ActivityExits from "../../../src/core/alterations/ActivityExits";
import {
	getOfferedExits, refuseIfBlocked
} from "../../../src/core/alterations/AlterationRefusal";
import {
	buildPlayer, PlayerValues
} from "../database/models/PlayerRowFixture";

const NOW = Date.UTC(2026, 10, 21, 12);
const HOUR_MS = 60 * 60 * 1000;

function activity(effect: Effect, endOffset = HOUR_MS): PlayerValues {
	return {
		effectId: effect.id,
		effectDuration: 120,
		effectEndDate: new Date(NOW + endOffset)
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

async function refusal(values: PlayerValues, action = BLOCKABLE_ACTIONS.RANKED_FIGHT): Promise<RequirementEffectPacket | undefined> {
	const response: CrowniclesPacket[] = [];
	const refused = await refuseIfBlocked(buildPlayer(values), {
		action,
		disallowedEffects: [Effect.NOT_STARTED, Effect.DEAD]
	}, response);
	expect(refused).toBe(response.length === 1);
	return response[0] as RequirementEffectPacket | undefined;
}

describe("The refusal of a command by an alteration", () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
		vi.spyOn(Maps, "isOnContinent").mockReturnValue(true);
		vi.spyOn(Maps, "isLeavingPveIsland").mockReturnValue(false);
		vi.spyOn(Maps, "isOnBoat").mockReturnValue(false);
		vi.spyOn(Maps, "isOnPveIsland").mockReturnValue(false);
		vi.spyOn(OnboardingZone, "isOnNewcomerCastleWay").mockReturnValue(false);
		vi.spyOn(ActivityExits, "computeSetOffCost").mockReturnValue({
			nominalHealthCost: 5, healthCost: 5, canSetOff: true
		});
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it("refuses nothing without an alteration refusing the action", async () => {
		expect(await refusal({})).toBeUndefined();
		expect(await refusal(activity(Effect.OCCUPIED), BLOCKABLE_ACTIONS.PET_FEED)).toBeUndefined();
		expect(await refusal(affection(Effect.HURT))).toBeUndefined();
	});

	it("tells the activity, its remaining time and the tokens to skip it", async () => {
		expect(await refusal(activity(Effect.OCCUPIED))).toEqual(expect.objectContaining({
			currentEffectId: Effect.OCCUPIED.id,
			remainingTime: HOUR_MS,
			exits: [ACTIVITY_EXITS.TOKENS]
		}));
	});

	it("still offers the tokens to a player who cannot afford them: the button opens the token merchant", async () => {
		expect((await refusal({
			...activity(Effect.WORKING),
			tokens: 0
		}))?.exits).toEqual([ACTIVITY_EXITS.TOKENS]);
	});

	it("offers no exit the player cannot take from a refusal, and the wake-up to a sleeping player", async () => {
		const jailed = await refusal(activity(Effect.JAILED));
		const asleep = await refusal(activity(Effect.SLEEPING));

		expect(jailed?.currentEffectId).toBe(Effect.JAILED.id);
		expect(jailed?.exits).toBeUndefined();
		expect(asleep?.exits).toEqual([ACTIVITY_EXITS.FORCED_WAKE]);
	});

	it("offers the tokens only where they can be used", async () => {
		vi.spyOn(Maps, "isOnContinent").mockReturnValue(false);

		expect((await refusal(activity(Effect.OCCUPIED)))?.exits).toBeUndefined();
	});

	it("hides the tokens a newcomer cannot afford on the way through the castle", async () => {
		vi.spyOn(OnboardingZone, "isOnNewcomerCastleWay").mockReturnValue(true);

		expect((await refusal(activity(Effect.OCCUPIED)))?.exits).toBeUndefined();
		const cost = calculateTokenCost(Effect.OCCUPIED.id, asMilliseconds(HOUR_MS));
		expect(cost.canUseTokens).toBe(true);
		expect((await refusal({
			...activity(Effect.OCCUPIED),
			tokens: cost.canUseTokens ? cost.cost : 0
		}))?.exits).toEqual([ACTIVITY_EXITS.TOKENS]);
	});

	it("tells the reason of an affection and its sheet, how to cure it", async () => {
		expect(await refusal(affection(Effect.SCARED), BLOCKABLE_ACTIONS.JOIN_BOAT)).toEqual(expect.objectContaining({
			currentEffectId: Effect.SCARED.id,
			remainingTime: HOUR_MS,
			affectionRefusal: {
				flag: AFFECTION_BLOCKING_FLAGS.FEARFUL,
				action: BLOCKABLE_ACTIONS.JOIN_BOAT
			},
			affectionSheet: expect.objectContaining({
				affectionId: Effect.SCARED.id,
				effects: ["fearful"]
			})
		}));
	});

	it("tells a state without exit nor sheet", async () => {
		const dead = await refusal(activity(Effect.DEAD));

		expect(dead).toEqual(expect.objectContaining({ currentEffectId: Effect.DEAD.id }));
		expect(dead?.exits).toBeUndefined();
		expect(dead?.affectionSheet).toBeUndefined();
	});

	it("offers the exits of the activity the player can take", () => {
		expect(getOfferedExits(buildPlayer(activity(Effect.FEET_HURT)), Effect.FEET_HURT)).toEqual([ACTIVITY_EXITS.TOKENS, ACTIVITY_EXITS.SET_OFF]);
		expect(getOfferedExits(buildPlayer(activity(Effect.FISHED)), Effect.FISHED)).toEqual([ACTIVITY_EXITS.TOKENS]);
		expect(getOfferedExits(buildPlayer(activity(Effect.JAILED)), Effect.JAILED)).toEqual([]);
	});

	it("offers to set off again on sore feet only when it leaves the player alive", () => {
		vi.mocked(ActivityExits.computeSetOffCost).mockReturnValue({
			nominalHealthCost: 40, healthCost: 40, canSetOff: false
		});

		expect(getOfferedExits(buildPlayer(activity(Effect.FEET_HURT)), Effect.FEET_HURT)).toEqual([ACTIVITY_EXITS.TOKENS]);
	});
});
