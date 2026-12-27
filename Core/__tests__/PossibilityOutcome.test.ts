import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import {
	KARMA_TIERS, KarmaConstants
} from "../../Lib/src/constants/KarmaConstants";
import { NumberChangeReason } from "../../Lib/src/constants/LogsConstants";
import {
	CrowniclesPacket, PacketContext
} from "../../Lib/src/packets/CrowniclesPacket";
import Player from "../src/core/database/game/models/Player";
import { applyPossibilityOutcome, PossibilityOutcome } from "../src/data/events/PossibilityOutcome";
import { applyOutcomeFightConsequencesUnderLock } from "../src/data/events/OutcomeFight";
import { RandomUtils } from "../../Lib/src/utils/RandomUtils";
import { BigEventConstants } from "../../Lib/src/constants/BigEventConstants";
import PetEntity from "../src/core/database/game/models/PetEntity";
import { Guild } from "../src/core/database/game/models/Guild";
import { PetFood } from "../../Lib/src/types/PetFood";
import { GiveFoodToGuildPacket } from "../../Lib/src/packets/utils/GiveFoodToGuildPacket";
import { NoFoodSpaceInGuildPacket } from "../../Lib/src/packets/utils/NoFoodSpaceInGuildPacket";
import { MissionsController } from "../src/core/missions/MissionsController";
import { Crownicles } from "../src/core/bot/Crownicles";
import { setCrowniclesInstanceForTests } from "../src/app";
import { PetConstants } from "../../Lib/src/constants/PetConstants";
import { CommandReportBigEventResultRes } from "../../Lib/src/packets/commands/CommandReportPacket";
import { PlayerAffectionFallenPacket } from "../../Lib/src/packets/events/PlayerAffectionFallenPacket";
import { ALTERATION_REMEDIES } from "../../Lib/src/constants/AlterationConstants";
import { Effect } from "../../Lib/src/types/Effect";
import { cureAffectionUnderLock } from "../src/core/alterations/PlayerAlterations";
import { TravelTime } from "../src/core/maps/TravelTime";
import { PlayerSmallEvents } from "../src/core/database/game/models/PlayerSmallEvent";

vi.mock("../src/core/database/game/models/InventorySlot", () => ({
	InventorySlots: { getPlayerActiveObjects: vi.fn().mockResolvedValue({}) }
}));

vi.mock("../src/core/database/game/models/PlayerSmallEvent", () => ({
	PlayerSmallEvents: { calculateCurrentScore: vi.fn().mockResolvedValue(0) }
}));

vi.mock("../src/core/maps/TravelTime", () => ({
	TravelTime: {
		timeTravelledToScore: vi.fn().mockReturnValue(0),
		getEffectDuration: vi.fn().mockReturnValue(45)
	}
}));

vi.mock("../../Lib/src/utils/RandomUtils", () => ({
	RandomUtils: {
		crowniclesRandom: {
			bool: vi.fn(),
			integer: vi.fn().mockReturnValue(0),
			pick: vi.fn()
		},
		variationInt: vi.fn().mockReturnValue(0)
	}
}));

vi.mock("../src/core/alterations/PlayerAlterations", () => ({
	cureAffectionUnderLock: vi.fn().mockResolvedValue(false)
}));

vi.mock("../src/core/blessings/BlessingManager", () => ({
	BlessingManager: {
		getInstance: () => ({
			applyMoneyBlessing: (amount: number): number => amount,
			getPetLoveMultiplier: (): number => 1,
			getScoreMultiplier: (): number => blessing.scoreMultiplier
		})
	}
}));

vi.mock("../src/core/onboarding/OnboardingExperience", () => ({
	reportExperience: (_player: unknown, amount: number): number => amount
}));
const blessing = vi.hoisted(() => ({ scoreMultiplier: 1 }));

describe("applyPossibilityOutcome", () => {
	it("persists money lost before experience reloads the player", async () => {
		let persistedMoney = 1000;
		const player = Object.create(Player.prototype) as Player;
		Object.assign(player, {
			id: 1,
			level: 10,
			money: persistedMoney,
			effectDuration: 0,
			effectId: "",
			addEnergy: vi.fn(),
			addExperience: vi.fn(async () => {
				player.money = persistedMoney;
				return player;
			}),
			addHealth: vi.fn().mockResolvedValue(undefined),
			addMoney: vi.fn(async ({ amount }: { amount: number }) => {
				player.money += amount;
				return player;
			}),
			addScore: vi.fn().mockResolvedValue(undefined),
			addTokens: vi.fn().mockResolvedValue(undefined),
			save: vi.fn(async () => {
				persistedMoney = player.money;
				return player;
			}),
			setLastReportWithEffect: vi.fn().mockResolvedValue(undefined)
		});

		await applyPossibilityOutcome({
			eventId: 1,
			possibilityName: "loseMoney",
			outcome: ["1", { money: -100 }],
			time: 0
		}, player, {} as PacketContext, []);

		expect(player.money).toBe(900);
		expect(player.save).toHaveBeenCalledOnce();
		expect(vi.mocked(player.save).mock.invocationCallOrder[0])
			.toBeLessThan(vi.mocked(player.addExperience).mock.invocationCallOrder[0]);
	});

	it("keeps experience and health gained when experience reloads the player", async () => {
		let persistedHealth = 1;
		const initialExperience = 100;
		let currentHealth = persistedHealth;
		let currentExperience = initialExperience;
		const player = Object.create(Player.prototype) as Player;
		Object.assign(player, {
			id: 1,
			level: 10,
			effectDuration: 0,
			effectId: "",
			addEnergy: vi.fn(),
			addExperience: vi.fn(async ({ amount }: { amount: number }) => {
				currentHealth = persistedHealth;
				currentExperience += amount;
				return player;
			}),
			addHealth: vi.fn(async ({ amount }: { amount: number }) => {
				// The health is saved under the lock of the player, before the experience reloads it
				currentHealth += amount;
				persistedHealth = currentHealth;
				return { applied: amount };
			}),
			addMoney: vi.fn().mockResolvedValue(undefined),
			addScore: vi.fn().mockResolvedValue(undefined),
			addTokens: vi.fn().mockResolvedValue(undefined),
			setLastReportWithEffect: vi.fn().mockResolvedValue(undefined)
		});
		const response: CrowniclesPacket[] = [];

		await applyPossibilityOutcome({
			eventId: 67,
			possibilityName: "accept",
			outcome: ["1", { health: 15 }],
			time: 0
		}, player, {} as PacketContext, response);

		expect(player.addExperience).toHaveBeenCalledWith({
			amount: expect.any(Number),
			reason: NumberChangeReason.BIG_EVENT,
			response
		});
		expect(player.addHealth).toHaveBeenCalledWith({
			amount: 15,
			reason: NumberChangeReason.BIG_EVENT,
			inlineAffectionShare: false,
			response
		});
		expect(vi.mocked(player.addHealth).mock.invocationCallOrder[0])
			.toBeLessThan(vi.mocked(player.addExperience).mock.invocationCallOrder[0]);
		expect(currentExperience).toBeGreaterThan(initialExperience);
		expect(currentHealth).toBe(16);
	});

	it.each([
		[true, 1],
		[false, 0]
	])("persists the bed use only when the outcome puts the player to bed (useBed: %s)", async (useBed, bedSaves) => {
		const lockedRow = Object.assign(Object.create(Player.prototype) as Player, {
			lastBedUsedAt: null,
			save: vi.fn().mockResolvedValue(undefined)
		});
		vi.spyOn(Player, "withLocked").mockImplementation(async (_id, mutation) => await mutation(lockedRow as never));
		const player = Object.create(Player.prototype) as Player;
		Object.assign(player, {
			id: 1,
			level: 10,
			lastBedUsedAt: null,
			effectDuration: 0,
			effectId: "",

			// The bare prototype has no Sequelize attribute setters, so the change tracking a real instance owns is provided here.
			_changed: new Set<string>(),
			addEnergy: vi.fn(),
			addExperience: vi.fn().mockResolvedValue(undefined),
			addHealth: vi.fn().mockResolvedValue(undefined),
			addMoney: vi.fn().mockResolvedValue(undefined),
			addScore: vi.fn().mockResolvedValue(undefined),
			addTokens: vi.fn().mockResolvedValue(undefined),
			setLastReportWithEffect: vi.fn().mockResolvedValue(undefined)
		});

		await applyPossibilityOutcome({
			eventId: 13,
			possibilityName: "goInn",
			outcome: ["0", { effect: "sleeping", useBed }],
			time: 0
		}, player, {} as PacketContext, []);

		expect(lockedRow.save).toHaveBeenCalledTimes(bedSaves);
		expect(player.lastBedUsedAt !== null).toBe(useBed);
		vi.restoreAllMocks();
	});

	describe("Pet love", () => {
		beforeEach(() => {
			setCrowniclesInstanceForTests({
				logsDatabase: { logPetLoveChange: vi.fn().mockResolvedValue(undefined) }
			} as unknown as Crownicles); // Only the log used by the pet love changes
			vi.spyOn(MissionsController, "update").mockResolvedValue(undefined);
		});

		afterEach(() => {
			setCrowniclesInstanceForTests(null);
			vi.restoreAllMocks();
		});

		const makePlayer = (): Player => Object.assign(Object.create(Player.prototype) as Player, {
			id: 1,
			level: 10,
			effectDuration: 0,
			effectId: "",
			addEnergy: vi.fn(),
			addExperience: vi.fn().mockResolvedValue(undefined),
			addHealth: vi.fn().mockResolvedValue(undefined),
			addMoney: vi.fn().mockResolvedValue(undefined),
			addScore: vi.fn().mockResolvedValue(undefined),
			addTokens: vi.fn().mockResolvedValue(undefined),
			setLastReportWithEffect: vi.fn().mockResolvedValue(undefined)
		});
		const resultPacket = (response: CrowniclesPacket[]): CommandReportBigEventResultRes =>
			response.find(packet => packet instanceof CommandReportBigEventResultRes) as CommandReportBigEventResultRes;

		it("saves the love the pet won and shows the change actually applied, capped at the maximum", async () => {
			const pet = Object.assign(Object.create(PetEntity.prototype) as PetEntity, {
				typeId: 1,
				lovePoints: PetConstants.MAX_LOVE_POINTS - 2,
				save: vi.fn().mockResolvedValue(undefined)
			});
			const response: CrowniclesPacket[] = [];

			await applyPossibilityOutcome({
				eventId: 19,
				possibilityName: "cook",
				outcome: ["5", { petLove: 5 }],
				time: 0,
				pet
			}, makePlayer(), {} as PacketContext, response);

			expect(pet.lovePoints).toBe(PetConstants.MAX_LOVE_POINTS);
			expect(pet.save).toHaveBeenCalledWith({ fields: ["lovePoints"] });
			expect(resultPacket(response).petLove).toBe(2);
		});

		it("changes nothing when the player has no pet available for the event", async () => {
			const response: CrowniclesPacket[] = [];

			await applyPossibilityOutcome({
				eventId: 19,
				possibilityName: "cook",
				outcome: ["5", { petLove: -3 }],
				time: 0,
				pet: null
			}, makePlayer(), {} as PacketContext, response);

			expect(resultPacket(response).petLove).toBeUndefined();
		});
	});

	describe("Food for the guild", () => {
		const makePlayer = (): Player => Object.assign(Object.create(Player.prototype) as Player, {
			id: 1,
			level: 10,
			effectDuration: 0,
			effectId: "",
			addExperience: vi.fn().mockResolvedValue(undefined),
			addScore: vi.fn().mockResolvedValue(undefined),
			setLastReportWithEffect: vi.fn().mockResolvedValue(undefined)
		});
		const butchFox = async (guild: Guild | null): Promise<CrowniclesPacket[]> => {
			const response: CrowniclesPacket[] = [];
			await applyPossibilityOutcome({
				eventId: 19,
				possibilityName: "butch",
				outcome: ["2", { giveFood: {
					type: PetFood.MEAT, quantity: 2
				} }],
				time: 0,
				guild
			}, makePlayer(), {} as PacketContext, response);
			return response;
		};

		it("stores the food in the guild and announces it after the outcome", async () => {
			const guild = {
				isStorageFullFor: (): boolean => false,
				addFood: vi.fn(),
				save: vi.fn().mockResolvedValue(undefined)
			};

			const response = await butchFox(guild as unknown as Guild); // Only the storage of the guild is used

			expect(guild.addFood).toHaveBeenCalledWith(PetFood.MEAT, 2, NumberChangeReason.BIG_EVENT);
			expect(guild.save).toHaveBeenCalledOnce();
			expect(response.map(packet => packet.constructor)).toEqual([CommandReportBigEventResultRes, GiveFoodToGuildPacket]);
		});

		it("does not tell a player without a guild that the storage of their guild is full", async () => {
			const response = await butchFox(null);

			expect(response.some(packet => packet instanceof NoFoodSpaceInGuildPacket)).toBe(false);
			expect(response).toHaveLength(1);
		});
	});

	describe("Remedies and affections", () => {
		const resultPacket = (response: CrowniclesPacket[]): CommandReportBigEventResultRes =>
			response.find(packet => packet instanceof CommandReportBigEventResultRes) as CommandReportBigEventResultRes;

		const makePlayer = (): Player => Object.assign(Object.create(Player.prototype) as Player, {
			id: 1,
			level: 10,
			effectDuration: 0,
			effectId: "",
			addEnergy: vi.fn(),
			addExperience: vi.fn().mockResolvedValue(undefined),
			addHealth: vi.fn().mockResolvedValue({ applied: 30 }),
			addMoney: vi.fn().mockResolvedValue(undefined),
			addScore: vi.fn().mockResolvedValue(undefined),
			addTokens: vi.fn().mockResolvedValue(undefined),
			markBedUsed: vi.fn().mockResolvedValue(undefined),
			setLastReportWithEffect: vi.fn().mockResolvedValue(undefined)
		});

		beforeEach(() => {
			vi.mocked(cureAffectionUnderLock).mockClear();
		});

		it("cures with the bed it offers, after starting the cooldown of the beds", async () => {
			const player = makePlayer();
			const response: CrowniclesPacket[] = [];

			await applyPossibilityOutcome({
				eventId: 13, possibilityName: "goInn", outcome: ["0", { useBed: true }], time: 0
			}, player, {} as PacketContext, response);

			expect(cureAffectionUnderLock).toHaveBeenCalledExactlyOnceWith(player, ALTERATION_REMEDIES.BED, {
				response, notify: true
			});
			expect(vi.mocked(player.markBedUsed).mock.invocationCallOrder[0])
				.toBeLessThan(vi.mocked(cureAffectionUnderLock).mock.invocationCallOrder[0]);
		});

		it("cures with the bed before the health of the outcome, so that a cured player gets it in full", async () => {
			const player = makePlayer();

			await applyPossibilityOutcome({
				eventId: 13, possibilityName: "goInn", outcome: ["0", { useBed: true, health: 30 }], time: 0
			}, player, {} as PacketContext, []);

			expect(vi.mocked(cureAffectionUnderLock).mock.invocationCallOrder[0])
				.toBeLessThan(vi.mocked(player.addHealth).mock.invocationCallOrder[0]);
		});

		it("cures like a meal with the feast it offers", async () => {
			const player = makePlayer();
			const response: CrowniclesPacket[] = [];

			await applyPossibilityOutcome({
				eventId: 30, possibilityName: "eat", outcome: ["0", { tags: ["bigFeast"] }], time: 0
			}, player, {} as PacketContext, response);

			expect(cureAffectionUnderLock).toHaveBeenCalledExactlyOnceWith(player, ALTERATION_REMEDIES.MEAL, {
				response, notify: true
			});
		});

		it("cures nothing without bed nor feast", async () => {
			await applyPossibilityOutcome({
				eventId: 30, possibilityName: "eat", outcome: ["0", { tags: ["otherTag"] }], time: 0
			}, makePlayer(), {} as PacketContext, []);

			expect(cureAffectionUnderLock).not.toHaveBeenCalled();
		});

		it("tells the affection it gives with its full duration, and the affection that drew the choice", async () => {
			const response: CrowniclesPacket[] = [];

			await applyPossibilityOutcome({
				eventId: 30,
				possibilityName: "eat",
				outcome: ["0", { effect: Effect.HURT.id }],
				time: 0,
				randomChoiceAffectionId: Effect.DRUNK.id
			}, makePlayer(), {} as PacketContext, response);

			expect(resultPacket(response)).toMatchObject({
				effect: {
					name: Effect.HURT.id, time: Effect.HURT.timeMinutes
				},
				randomChoiceAffectionId: Effect.DRUNK.id
			});
		});
	});

	describe("Karma", () => {
		const resultPacket = (response: CrowniclesPacket[]): CommandReportBigEventResultRes =>
			response.find(packet => packet instanceof CommandReportBigEventResultRes) as CommandReportBigEventResultRes;

		const applyKarma = async (karma: number | undefined, applied = karma, playerKarma = 0): Promise<{ player: Player; response: CrowniclesPacket[] }> => {
			const player = Object.assign(Object.create(Player.prototype) as Player, {
				id: 1,
				level: 10,
				effectDuration: 0,
				effectId: "",
				addEnergy: vi.fn(),
				addExperience: vi.fn().mockResolvedValue(undefined),
				addHealth: vi.fn().mockResolvedValue(undefined),
				karma: playerKarma,
				addKarma: vi.fn(function(this: Player) {
					this.karma += applied ?? 0;
					return Promise.resolve(applied);
				}),
				addMoney: vi.fn().mockResolvedValue(undefined),
				addScore: vi.fn().mockResolvedValue(undefined),
				addTokens: vi.fn().mockResolvedValue(undefined),
				setLastReportWithEffect: vi.fn().mockResolvedValue(undefined)
			});
			const response: CrowniclesPacket[] = [];
			await applyPossibilityOutcome({
				eventId: 4,
				possibilityName: "wish",
				outcome: ["8", karma === undefined ? {} : { karma }],
				time: 0
			}, player, {} as PacketContext, response);
			return { player, response };
		};

		it("tells the front whether the karma improves or worsens", async () => {
			const improved = await applyKarma(2);
			const worsened = await applyKarma(-5);

			expect(improved.player.addKarma).toHaveBeenCalledWith(2, improved.response, expect.anything());
			expect(resultPacket(improved.response).karma).toBe(2);
			expect(resultPacket(worsened.response).karma).toBe(-5);
		});

		it("tells the front what people know of the player after the change, not before", async () => {
			const known = await applyKarma(2, 2, KarmaConstants.THRESHOLDS.WELL_REGARDED_MIN - 1);
			const distrusted = await applyKarma(-5, -5, KarmaConstants.THRESHOLDS.DISTRUSTED_MAX + 1);

			expect(resultPacket(known.response).karmaTier).toBe(KARMA_TIERS.WELL_REGARDED);
			expect(resultPacket(distrusted.response).karmaTier).toBe(KARMA_TIERS.DISTRUSTED);
		});

		it("sends no karma when the player is already at the bound", async () => {
			const { response } = await applyKarma(2, 0);

			expect(resultPacket(response).karma).toBeUndefined();
			expect(resultPacket(response).karmaTier).toBeUndefined();
		});

		it("sends no karma when the outcome does not change it", async () => {
			const { response } = await applyKarma(undefined);

			expect(resultPacket(response).karma).toBeUndefined();
		});
	});
});
describe("applyPossibilityOutcome of a lethal report", () => {
	const resultPacket = (response: CrowniclesPacket[]): CommandReportBigEventResultRes =>
		response.find(packet => packet instanceof CommandReportBigEventResultRes) as CommandReportBigEventResultRes;

	/**
	 * A player whose health change kills them when it brings the health to 0, the cap of a loss applied as Player.addHealth does
	 */
	const makePlayer = (health: number, lossCap = 1000): Player => {
		const player = Object.assign(Object.create(Player.prototype) as Player, {
			id: 1,
			level: 10,
			effectDuration: 0,
			effectId: Effect.NO_EFFECT.id,
			deathEffectId: null,
			deathEffectLostTime: 0,
			addEnergy: vi.fn(),
			addExperience: vi.fn().mockResolvedValue(undefined),
			addHealth: vi.fn((parameters: { amount: number; uncappedLoss?: boolean }) => {
				if (!parameters.uncappedLoss) {
					parameters.amount = Math.max(parameters.amount, -lossCap);
				}
				const before = health;
				health = Math.max(0, health + parameters.amount);
				if (health === 0) {
					player.effectId = Effect.DEAD.id;
				}
				return Promise.resolve({ applied: health - before });
			}),
			getHealthValue: () => health,
			addMoney: vi.fn().mockResolvedValue(undefined),
			addScore: vi.fn().mockResolvedValue(undefined),
			addTokens: vi.fn().mockResolvedValue(undefined),
			save: vi.fn().mockResolvedValue(undefined),
			setLastReportWithEffect: vi.fn().mockResolvedValue(undefined)
		});
		return player;
	};

	beforeEach(() => {
		vi.mocked(TravelTime.timeTravelledToScore).mockReturnValue(120);
		vi.mocked(PlayerSmallEvents.calculateCurrentScore).mockResolvedValue(30);
	});

	afterEach(() => {
		vi.mocked(TravelTime.timeTravelledToScore).mockReturnValue(0);
		vi.mocked(PlayerSmallEvents.calculateCurrentScore).mockResolvedValue(0);
		blessing.scoreMultiplier = 1;
	});

	it("credits the score of the trip, the small events and the outcome, blessing included, and shows that one", async () => {
		blessing.scoreMultiplier = 2;
		const player = makePlayer(100);
		const response: CrowniclesPacket[] = [];

		const applied = await applyPossibilityOutcome({
			eventId: 4, possibilityName: "wish", outcome: ["1", { bonusPoints: 50 }], time: 0
		}, player, {} as PacketContext, response);

		expect(player.addScore).toHaveBeenCalledWith({
			response, amount: 400, reason: NumberChangeReason.BIG_EVENT, ignoreBlessing: true
		});
		expect(resultPacket(response).score).toBe(400);
		expect(applied.scoreAfterFight).toBe(0);
	});

	it("gives no points for the report that kills, and shows none", async () => {
		const player = makePlayer(20);
		const response: CrowniclesPacket[] = [];

		await applyPossibilityOutcome({
			eventId: 4, possibilityName: "wish", outcome: ["1", { health: -30, bonusPoints: 50 }], time: 0
		}, player, {} as PacketContext, response);

		expect(player.isDead()).toBe(true);
		expect(player.addScore).not.toHaveBeenCalled();
		expect(resultPacket(response).score).toBe(0);
	});

	it("gives no points for a oneshot, which ignores the cap of a loss", async () => {
		const player = makePlayer(80, 10);
		const response: CrowniclesPacket[] = [];

		await applyPossibilityOutcome({
			eventId: 4, possibilityName: "wish", outcome: ["1", { oneshot: true }], time: 0
		}, player, {} as PacketContext, response);

		expect(player.isDead()).toBe(true);
		expect(player.addScore).not.toHaveBeenCalled();
		expect(resultPacket(response).oneshot).toBe(true);
	});

	it("shows the health loss actually applied once capped", async () => {
		const player = makePlayer(100, 60);
		const response: CrowniclesPacket[] = [];

		await applyPossibilityOutcome({
			eventId: 4, possibilityName: "wish", outcome: ["1", { health: -120 }], time: 0
		}, player, {} as PacketContext, response);

		expect(resultPacket(response).health).toBe(-60);
		expect(player.isDead()).toBe(false);
		expect(player.addScore).toHaveBeenCalled();
	});

	it("varies the health of the outcome before the cap of a loss", async () => {
		const loseHealth = async (lossCap: number): Promise<number> => {
			vi.mocked(RandomUtils.variationInt).mockReturnValueOnce(-6);
			const response: CrowniclesPacket[] = [];
			await applyPossibilityOutcome({
				eventId: 4, possibilityName: "wish", outcome: ["1", { health: -30 }], time: 0
			}, makePlayer(100, lossCap), {} as PacketContext, response);
			return resultPacket(response).health;
		};

		expect(await loseHealth(1000)).toBe(-36);
		expect(RandomUtils.variationInt).toHaveBeenCalledWith(6);
		expect(await loseHealth(32)).toBe(-32);
	});

	it("varies the money lost, but not the price the player pays", async () => {
		const changeMoney = async (outcome: PossibilityOutcome): Promise<number> => {
			vi.mocked(RandomUtils.variationInt).mockReset().mockReturnValue(20);
			const player = Object.assign(makePlayer(100), {
				money: 1000,
				addMoney: vi.fn(({ amount }: { amount: number }) => {
					player.money += amount;
					return Promise.resolve(player);
				}),
				spendMoney: vi.fn(({ amount }: { amount: number }) => {
					player.money -= amount;
					return Promise.resolve(player);
				})
			});
			await applyPossibilityOutcome({
				eventId: 4, possibilityName: "wish", outcome: ["1", outcome], time: 0
			}, player, {} as PacketContext, []);
			vi.mocked(RandomUtils.variationInt).mockReset().mockReturnValue(0);
			return player.money - 1000;
		};

		expect(await changeMoney({ money: -100 })).toBe(-80);
		expect(await changeMoney({ money: 100 })).toBe(120);
		expect(await changeMoney({
			money: -100, tags: [BigEventConstants.MONEY_USAGE_TAG]
		})).toBe(-100);
	});

	it("varies the money and the health of the fight of an outcome", async () => {
		vi.mocked(RandomUtils.variationInt).mockReturnValueOnce(-30).mockReturnValueOnce(2);
		const player = makePlayer(100);

		const result = await applyOutcomeFightConsequencesUnderLock({
			money: -150, health: -15
		}, player, []);

		expect(player.addMoney).toHaveBeenCalledWith(expect.objectContaining({ amount: -180 }));
		expect(result.health).toBe(-13);
	});

	it("keeps the alteration of the lethal outcome for /respawn instead of applying it over the death", async () => {
		const player = makePlayer(10);
		const response: CrowniclesPacket[] = [];

		await applyPossibilityOutcome({
			eventId: 4, possibilityName: "wish", outcome: ["1", { health: -30, effect: Effect.OCCUPIED.id, lostTime: 45 }], time: 0
		}, player, {} as PacketContext, response);

		expect(player.setLastReportWithEffect).not.toHaveBeenCalled();
		expect(player.effectId).toBe(Effect.DEAD.id);
		expect(player.deathEffectId).toBe(Effect.OCCUPIED.id);
		expect(player.deathEffectLostTime).toBe(45);
		expect(player.save).toHaveBeenCalled();
		expect(resultPacket(response).effect).toBeUndefined();
		expect(resultPacket(response).affectionNotice).toBeUndefined();
	});

	it("embeds the affection in the event result without a standalone notice", async () => {
		const player = makePlayer(100);
		const response: CrowniclesPacket[] = [];
		vi.mocked(player.setLastReportWithEffect).mockImplementationOnce((_time, effect) => {
			player.affectionId = effect.id;
			player.affectionEndDate = new Date(Date.now() + 60_000);
			return Promise.resolve();
		});
		await applyPossibilityOutcome({
			eventId: 4, possibilityName: "wish", outcome: ["1", { effect: Effect.TIRED.id }], time: 0
		}, player, {} as PacketContext, response);

		expect(response.some(packet => packet instanceof PlayerAffectionFallenPacket)).toBe(false);
		expect(resultPacket(response).affectionNotice).toMatchObject({
			sheet: { affectionId: Effect.TIRED.id }
		});
	});

	it("applies the alteration of an outcome the player survives", async () => {
		const player = makePlayer(100);

		await applyPossibilityOutcome({
			eventId: 4, possibilityName: "wish", outcome: ["1", { health: -30, effect: Effect.OCCUPIED.id, lostTime: 45 }], time: 0
		}, player, {} as PacketContext, []);

		expect(player.setLastReportWithEffect).toHaveBeenCalledWith(45, Effect.OCCUPIED, NumberChangeReason.BIG_EVENT, expect.any(Array));
		expect(player.deathEffectId).toBeNull();
	});

	it("holds the score shown with an outcome starting a fight until the player survives it", async () => {
		const player = makePlayer(100);
		const response: CrowniclesPacket[] = [];

		const applied = await applyPossibilityOutcome({
			eventId: 4, possibilityName: "wish", outcome: ["1", { fight: { monster: "bandit", level: 10 } }], time: 0
		}, player, {} as PacketContext, response);

		expect(player.addScore).not.toHaveBeenCalled();
		expect(resultPacket(response).score).toBe(150);
		expect(applied.scoreAfterFight).toBe(150);
	});
});
