import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { getMapTypesDestinationLinks, getValidOutcomesForPlayer, PossibilityOutcome } from "../../../src/data/events/PossibilityOutcome";
import { pickMaterialsToConsume } from "../../../src/data/events/OutcomeMaterials";
import Player from "../../../src/core/database/game/models/Player";
import { PlayerMissionsInfos } from "../../../src/core/database/game/models/PlayerMissionsInfo";
import { PetEntities } from "../../../src/core/database/game/models/PetEntity";
import { InventorySlots } from "../../../src/core/database/game/models/InventorySlot";
import { PetDataController } from "../../../src/data/Pet";
import { Materials } from "../../../src/core/database/game/models/Material";
import { MaterialDataController } from "../../../src/data/Material";
import { PetConstants, PetTag } from "../../../../Lib/src/constants/PetConstants";
import { ItemConstants } from "../../../../Lib/src/constants/ItemConstants";
import { PlayerBadgesManager } from "../../../src/core/database/game/models/PlayerBadges";
import { Badge } from "../../../../Lib/src/types/Badge";
import { PetExpeditions } from "../../../src/core/database/game/models/PetExpedition";
import { PlayerTalismansManager } from "../../../src/core/database/game/models/PlayerTalismans";
import { HomeConstants } from "../../../../Lib/src/constants/HomeConstants";
import { EventTraces } from "../../../src/data/events/EventTraces";
import { BigEventConstants } from "../../../../Lib/src/constants/BigEventConstants";

// Mock des dépendances
vi.mock("../../../src/core/database/game/models/PlayerMissionsInfo");
vi.mock("../../../src/core/database/game/models/PetEntity");
vi.mock("../../../src/core/database/game/models/InventorySlot");
vi.mock("../../../src/data/Pet");
vi.mock("../../../src/core/database/game/models/Material");
vi.mock("../../../src/data/Material");
vi.mock("../../../src/core/database/game/models/PlayerBadges");
vi.mock("../../../src/core/database/game/models/PetExpedition");
vi.mock("../../../src/core/database/game/models/PlayerTalismans");

describe("PossibilityOutcome Requirements", () => {
	let mockPlayer: Partial<Player>;
	let outcomes: { [key: string]: PossibilityOutcome };

	beforeEach(() => {
		// Créer un joueur mock
		mockPlayer = {
			id: 1,
			level: 10,
			getHealth: vi.fn().mockReturnValue(100),
			karma: 50,
			class: 1,
			petId: 123,
			getCumulativeDefense: vi.fn().mockReturnValue(20),
			getCumulativeAttack: vi.fn().mockReturnValue(15),
			getEventSpeed: vi.fn().mockReturnValue(10)
		} as Partial<Player>;

		// Mock des inventaires actifs
		vi.mocked(InventorySlots.getPlayerActiveObjects).mockResolvedValue({} as any);

		// Définir des outcomes de test
		outcomes = {
			basicOutcome: {
				health: 10,
				money: 50
			},
			levelRequirement: {
				requirements: {
					level: { min: 5, max: 15 }
				},
				health: 20
			},
			campaignRequirement: {
				requirements: {
					campaignCurrentMissionId: 3
				},
				money: 100
			},
			petTypeRequirement: {
				requirements: {
					validPetTypeIds: [42]
				},
				gems: 5
			},
			petRarityRequirement: {
				requirements: {
					petRarity: { min: 2, max: 4 }
				},
				bonusExperience: 150
			},
			noPetRequirement: {
				requirements: {
					validPetTypeIds: [1]
				},
				health: -10
			}
		};
	});

	describe("Campaign Requirements", () => {
		it("should pass when campaign requirement matches", async () => {
			// Mock mission info avec la bonne progression de campagne
			vi.mocked(PlayerMissionsInfos.getOfPlayer).mockResolvedValue({
				campaignProgression: 3
			} as any);

			const validOutcomes = await getValidOutcomesForPlayer(
				{ campaignRequirement: outcomes.campaignRequirement },
				mockPlayer as Player
			);

			expect(validOutcomes).toHaveLength(1);
			expect(validOutcomes[0][0]).toBe("campaignRequirement");
		});

		it("should fail when campaign requirement doesn't match", async () => {
			// Mock mission info avec une progression différente
			vi.mocked(PlayerMissionsInfos.getOfPlayer).mockResolvedValue({
				campaignProgression: 5
			} as any);

			const validOutcomes = await getValidOutcomesForPlayer(
				{ campaignRequirement: outcomes.campaignRequirement },
				mockPlayer as Player
			);

			expect(validOutcomes).toHaveLength(0);
		});
	});

	describe("Intro variant requirement", () => {
		const trace = {
			requirements: { introVariant: "newRecruit" }, money: 150
		};

		it("should only allow the outcome when this occurrence of the event shows the variant", async () => {
			const valid = await getValidOutcomesForPlayer({ trace }, mockPlayer as Player, new EventTraces("newRecruit"));

			expect(valid.map(([key]) => key)).toEqual(["trace"]);
		});

		it("should hide the outcome without the variant, or with another one", async () => {
			await expect(getValidOutcomesForPlayer({ trace }, mockPlayer as Player)).resolves.toEqual([]);
			await expect(getValidOutcomesForPlayer({ trace }, mockPlayer as Player, new EventTraces("otherVariant"))).resolves.toEqual([]);
		});

		it("should hide the outcome that leaves the trace while the intro shows its variant, and only then", async () => {
			const leavesTrace = {
				requirements: { excludedIntroVariants: ["newRecruit"] }, introVariant: "newRecruit"
			};

			await expect(getValidOutcomesForPlayer({ leavesTrace }, mockPlayer as Player, new EventTraces("newRecruit"))).resolves.toEqual([]);
			await expect(getValidOutcomesForPlayer({ leavesTrace }, mockPlayer as Player)).resolves.toHaveLength(1);
			await expect(getValidOutcomesForPlayer({ leavesTrace }, mockPlayer as Player, new EventTraces("otherVariant"))).resolves.toHaveLength(1);
		});

		it("should not take the trace of another event for the one this occurrence shows", async () => {
			const carriesAmulet = new EventTraces(undefined, new Map([[28, "newRecruit"]]));

			await expect(getValidOutcomesForPlayer({ trace }, mockPlayer as Player, carriesAmulet)).resolves.toEqual([]);
		});
	});

	describe("Trace of another event requirement", () => {
		const amulet = { eventId: 28, introVariant: "amulet" };
		const outcomesReadingTheAmulet: { [key: string]: PossibilityOutcome } = {
			noticed: { requirements: { traces: [amulet] }, money: 50 },
			unnoticed: { requirements: { excludedTraces: [amulet] } }
		};
		const validKeys = async (traces?: EventTraces): Promise<string[]> =>
			(await getValidOutcomesForPlayer(outcomesReadingTheAmulet, mockPlayer as Player, traces)).map(([key]) => key);

		it("should allow the outcome that asks for the trace, and hide the one that excludes it, when the player carries it", async () => {
			await expect(validKeys(new EventTraces(undefined, new Map([[28, "amulet"]])))).resolves.toEqual(["noticed"]);
		});

		it("should do the reverse when the player carries no trace of the event", async () => {
			await expect(validKeys()).resolves.toEqual(["unnoticed"]);
		});

		it("should read the trace of the named event only, with the named variant only", async () => {
			await expect(validKeys(new EventTraces(undefined, new Map([[28, "otherVariant"]])))).resolves.toEqual(["unnoticed"]);
			await expect(validKeys(new EventTraces(undefined, new Map([[20, "amulet"]])))).resolves.toEqual(["unnoticed"]);
			await expect(validKeys(new EventTraces("amulet"))).resolves.toEqual(["unnoticed"]);
		});

		it("should ask for every listed trace", async () => {
			const both = { requirements: { traces: [amulet, { eventId: 20, introVariant: "newRecruit" }] } };
			const onlyAmulet = new EventTraces(undefined, new Map([[28, "amulet"]]));
			const amuletAndRecruit = new EventTraces(undefined, new Map([[28, "amulet"], [20, "newRecruit"]]));

			await expect(getValidOutcomesForPlayer({ both }, mockPlayer as Player, onlyAmulet)).resolves.toEqual([]);
			await expect(getValidOutcomesForPlayer({ both }, mockPlayer as Player, amuletAndRecruit)).resolves.toHaveLength(1);
		});
	});

	describe("Pet Type Requirements", () => {
		it("should pass when pet type matches (single type)", async () => {
			// Mock pet entity avec le bon type
			vi.mocked(PetEntities.getById).mockResolvedValue({
				typeId: 42
			} as any);

			const validOutcomes = await getValidOutcomesForPlayer(
				{ petTypeRequirement: outcomes.petTypeRequirement },
				mockPlayer as Player
			);

			expect(validOutcomes).toHaveLength(1);
			expect(validOutcomes[0][0]).toBe("petTypeRequirement");
		});

		it("should pass when pet type matches (multiple valid types)", async () => {
			// Mock pet entity avec un type dans la liste
			vi.mocked(PetEntities.getById).mockResolvedValue({
				typeId: 99
			} as any);

			const multiTypesOutcome = {
				requirements: {
					validPetTypeIds: [42, 99, 123]
				},
				gems: 10
			};

			const validOutcomes = await getValidOutcomesForPlayer(
				{ multiTypes: multiTypesOutcome },
				mockPlayer as Player
			);

			expect(validOutcomes).toHaveLength(1);
			expect(validOutcomes[0][0]).toBe("multiTypes");
		});

		it("should fail when pet type doesn't match", async () => {
			// Mock pet entity avec un type différent
			vi.mocked(PetEntities.getById).mockResolvedValue({
				typeId: 999
			} as any);

			const validOutcomes = await getValidOutcomesForPlayer(
				{ petTypeRequirement: outcomes.petTypeRequirement },
				mockPlayer as Player
			);

			expect(validOutcomes).toHaveLength(0);
		});

		it("should fail when pet type not in list (multiple valid types)", async () => {
			// Mock pet entity avec un type non présent dans la liste
			vi.mocked(PetEntities.getById).mockResolvedValue({
				typeId: 999
			} as any);

			const multiTypesOutcome = {
				requirements: {
					validPetTypeIds: [42, 99, 123]
				},
				gems: 10
			};

			const validOutcomes = await getValidOutcomesForPlayer(
				{ multiTypes: multiTypesOutcome },
				mockPlayer as Player
			);

			expect(validOutcomes).toHaveLength(0);
		});

		it("should fail when player has no pet", async () => {
			// Joueur sans pet
			mockPlayer.petId = undefined;

			const validOutcomes = await getValidOutcomesForPlayer(
				{ noPetRequirement: outcomes.noPetRequirement },
				mockPlayer as Player
			);

			expect(validOutcomes).toHaveLength(0);
		});
	});

	describe("Pet Rarity Requirements", () => {
		beforeEach(() => {
			// Mock pet entity
			vi.mocked(PetEntities.getById).mockResolvedValue({
				typeId: 42
			} as any);
		});

		it("should pass when pet rarity is within range", async () => {
			// Mock pet data avec rareté dans la range
			vi.mocked(PetDataController.instance.getById).mockReturnValue({
				rarity: 3
			} as any);

			const validOutcomes = await getValidOutcomesForPlayer(
				{ petRarityRequirement: outcomes.petRarityRequirement },
				mockPlayer as Player
			);

			expect(validOutcomes).toHaveLength(1);
			expect(validOutcomes[0][0]).toBe("petRarityRequirement");
		});

		it("should fail when pet rarity is below minimum", async () => {
			// Mock pet data avec rareté trop faible
			vi.mocked(PetDataController.instance.getById).mockReturnValue({
				rarity: 1
			} as any);

			const validOutcomes = await getValidOutcomesForPlayer(
				{ petRarityRequirement: outcomes.petRarityRequirement },
				mockPlayer as Player
			);

			expect(validOutcomes).toHaveLength(0);
		});

		it("should fail when pet rarity is above maximum", async () => {
			// Mock pet data avec rareté trop élevée
			vi.mocked(PetDataController.instance.getById).mockReturnValue({
				rarity: 5
			} as any);

			const validOutcomes = await getValidOutcomesForPlayer(
				{ petRarityRequirement: outcomes.petRarityRequirement },
				mockPlayer as Player
			);

			expect(validOutcomes).toHaveLength(0);
		});

		it("should fail when player has no pet for rarity requirement", async () => {
			// Joueur sans pet
			mockPlayer.petId = undefined;

			const validOutcomes = await getValidOutcomesForPlayer(
				{ petRarityRequirement: outcomes.petRarityRequirement },
				mockPlayer as Player
			);

			expect(validOutcomes).toHaveLength(0);
		});
	});

	describe("Pet tag requirements", () => {
		const isValid = async (petTags: PetTag[]): Promise<boolean> =>
			(await getValidOutcomesForPlayer({ outcome: { requirements: { petTags } } }, mockPlayer as Player)).length === 1;

		beforeEach(() => {
			vi.mocked(PetEntities.getById).mockResolvedValue({ typeId: 58 } as any);
			vi.mocked(PetDataController.instance.getById).mockReturnValue({
				rarity: 6,
				hasTag: (tag: string) => tag === PetConstants.TAGS.FLYING
			} as any);
		});

		it("should accept a pet carrying one of the tags", async () => {
			expect(await isValid([PetConstants.TAGS.KEEN_NOSE, PetConstants.TAGS.FLYING])).toBe(true);
		});

		it("checks type, exclusion, rarity and tags against the same available pet", async () => {
			vi.mocked(PetEntities.getById).mockClear();
			const requirements = {
				validPetTypeIds: [58],
				excludedPetTypeIds: [19],
				petRarity: { min: 6 },
				petTags: [PetConstants.TAGS.FLYING]
			};
			const valid = await getValidOutcomesForPlayer({ fly: { requirements } }, mockPlayer as Player);
			expect(valid.map(([id]) => id)).toEqual(["fly"]);
			expect(PetEntities.getById).toHaveBeenCalledOnce();
		});

		it("should reject a pet carrying none of the tags", async () => {
			expect(await isValid([PetConstants.TAGS.MOUNT])).toBe(false);
		});

		it("should reject a player without a pet", async () => {
			mockPlayer = { ...mockPlayer, petId: null } as Partial<Player>;
			expect(await isValid([PetConstants.TAGS.FLYING])).toBe(false);
		});
	});

	describe("Pet on an expedition", () => {
		const isValid = async (requirements: PossibilityOutcome["requirements"]): Promise<boolean> =>
			(await getValidOutcomesForPlayer({ outcome: { requirements } }, mockPlayer as Player)).length === 1;

		beforeEach(() => {
			vi.mocked(PetEntities.getById).mockResolvedValue({ typeId: 58 } as any);
			vi.mocked(PetDataController.instance.getById).mockReturnValue({
				rarity: 6,
				hasTag: (tag: string) => tag === PetConstants.TAGS.FLYING
			} as any);
			vi.mocked(PetExpeditions.getActiveExpeditionForPlayer).mockResolvedValue({ id: 1 } as any);
		});

		it("should not count a pet on an expedition without the clone talisman", async () => {
			vi.mocked(PlayerTalismansManager.getOfPlayer).mockResolvedValue({ hasCloneTalisman: false } as any);
			expect(await isValid({ validPetTypeIds: [58] })).toBe(false);
			expect(await isValid({ petTags: [PetConstants.TAGS.FLYING] })).toBe(false);
			expect(await isValid({ petRarity: { min: 1 } })).toBe(false);
		});

		it("should count a pet on an expedition with the clone talisman", async () => {
			vi.mocked(PlayerTalismansManager.getOfPlayer).mockResolvedValue({ hasCloneTalisman: true } as any);
			expect(await isValid({ validPetTypeIds: [58] })).toBe(true);
			expect(await isValid({ petTags: [PetConstants.TAGS.FLYING] })).toBe(true);
			expect(await isValid({ petRarity: { min: 1 } })).toBe(true);
		});

		it("should count a pet that is not on an expedition", async () => {
			vi.mocked(PetExpeditions.getActiveExpeditionForPlayer).mockResolvedValue(null);
			vi.mocked(PlayerTalismansManager.getOfPlayer).mockResolvedValue({ hasCloneTalisman: false } as any);
			expect(await isValid({ validPetTypeIds: [58] })).toBe(true);
		});
	});

	describe("Pet ownership", () => {
		const isValid = async (hasPet: boolean): Promise<boolean> =>
			(await getValidOutcomesForPlayer({ outcome: { requirements: { hasPet } } }, mockPlayer as Player)).length === 1;

		afterEach(() => {
			vi.mocked(PetExpeditions.getActiveExpeditionForPlayer).mockResolvedValue(null);
		});

		it("should keep an outcome without pet for a player who owns none", async () => {
			mockPlayer = { ...mockPlayer, petId: null } as Partial<Player>;
			expect(await isValid(false)).toBe(true);
			expect(await isValid(true)).toBe(false);
		});

		it("should count a pet away on an expedition as owned, so the player cannot adopt another one", async () => {
			vi.mocked(PetEntities.getById).mockResolvedValue({ typeId: 58 } as any);
			vi.mocked(PetExpeditions.getActiveExpeditionForPlayer).mockResolvedValue({ id: 1 } as any);
			vi.mocked(PlayerTalismansManager.getOfPlayer).mockResolvedValue({ hasCloneTalisman: false } as any);
			expect(await isValid(true)).toBe(true);
			expect(await isValid(false)).toBe(false);
		});
	});

	describe("Excluded pets", () => {
		const isValid = async (): Promise<boolean> =>
			(await getValidOutcomesForPlayer({ outcome: { requirements: { excludedPetTypeIds: [10, 19] } } }, mockPlayer as Player)).length === 1;

		it("should hide the outcome from a player whose pet is one of the excluded types", async () => {
			vi.mocked(PetEntities.getById).mockResolvedValue({ typeId: 19 } as any);
			expect(await isValid()).toBe(false);
		});

		it("should keep the outcome for another pet and for a player without a pet", async () => {
			vi.mocked(PetEntities.getById).mockResolvedValue({ typeId: 1 } as any);
			expect(await isValid()).toBe(true);
			mockPlayer = { ...mockPlayer, petId: null } as Partial<Player>;
			expect(await isValid()).toBe(true);
		});
	});

	describe("Bed outcomes", () => {
		const isBedOutcomeValid = async (lastBedUsedAt: Date | null): Promise<boolean> => {
			mockPlayer = { ...mockPlayer, lastBedUsedAt } as Partial<Player>;
			return (await getValidOutcomesForPlayer({ outcome: { useBed: true, effect: "sleeping" } }, mockPlayer as Player)).length === 1;
		};

		it("should offer the bed to a player who never slept in one", async () => {
			expect(await isBedOutcomeValid(null)).toBe(true);
		});

		it("should hide the bed while the bed cooldown runs", async () => {
			expect(await isBedOutcomeValid(new Date(Date.now() - HomeConstants.BED_COOLDOWN_MS + 60_000))).toBe(false);
		});

		it("should offer the bed again once the cooldown is over", async () => {
			expect(await isBedOutcomeValid(new Date(Date.now() - HomeConstants.BED_COOLDOWN_MS - 1))).toBe(true);
		});
	});

	describe("Paid outcomes while the money is frozen", () => {
		const paid: PossibilityOutcome = { money: -350, tags: [BigEventConstants.MONEY_USAGE_TAG] };
		const lost: PossibilityOutcome = { money: -150 };
		const withDebt = (debt: number): Player => ({
			...mockPlayer,
			isMoneyFrozen: () => debt > 0
		}) as Player;

		it("should hide the outcomes the player pays for while they owe a debt, not the money they lose", async () => {
			expect(await getValidOutcomesForPlayer({
				paid, lost
			}, withDebt(500))).toEqual([["lost", lost]]);
		});

		it("should offer them again once the debt is repaid", async () => {
			expect(await getValidOutcomesForPlayer({
				paid, lost
			}, withDebt(0))).toEqual([["paid", paid], ["lost", lost]]);
		});
	});

	describe("Outcomes avoiding the previous map", () => {
		// The Bois Hurlant (22): Claire de Ville (23) is its only city, next to the Route Grimpante (24)
		const BOIS_HURLANT = 22;
		const CLAIRE_DE_VILLE = 23;
		const ROUTE_GRIMPANTE = 24;
		const playerComingFrom = (previousMapId: number): Player => ({
			...mockPlayer,
			getDestinationId: () => BOIS_HURLANT,
			getPreviousMapId: () => previousMapId
		}) as Player;
		const endMaps = (outcome: PossibilityOutcome, previousMapId: number): number[] =>
			getMapTypesDestinationLinks(outcome, playerComingFrom(previousMapId)).map(link => link.endMap);

		it("should hide the outcome from a player coming from its only destination", async () => {
			const lift: PossibilityOutcome = { mapTypesDestination: ["ci"], avoidPreviousMap: true };
			expect(await getValidOutcomesForPlayer({ lift }, playerComingFrom(CLAIRE_DE_VILLE))).toEqual([]);
			expect(await getValidOutcomesForPlayer({ lift }, playerComingFrom(ROUTE_GRIMPANTE))).toEqual([["lift", lift]]);
			expect(endMaps(lift, ROUTE_GRIMPANTE)).toEqual([CLAIRE_DE_VILLE]);
		});

		it("should send the player to another destination of the outcome, never back", () => {
			const lift: PossibilityOutcome = { mapTypesDestination: ["ci", "ro"], avoidPreviousMap: true };
			expect(endMaps(lift, CLAIRE_DE_VILLE)).toEqual([ROUTE_GRIMPANTE]);
		});

		it("should still send back the player when the outcome does not avoid the previous map", async () => {
			const deliverToTheGuard: PossibilityOutcome = { mapTypesDestination: ["ci"] };
			expect(await getValidOutcomesForPlayer({ deliverToTheGuard }, playerComingFrom(CLAIRE_DE_VILLE))).toHaveLength(1);
			expect(endMaps(deliverToTheGuard, CLAIRE_DE_VILLE)).toEqual([CLAIRE_DE_VILLE]);
		});

		// The Plage Sentinelle (1) only leads to Mergagnan (26): a player coming from there has no other way out
		it("should send the player back from a dead end when the outcome leaves the previous map out by default", () => {
			const leaveTheFog: PossibilityOutcome = { mapTypesExcludeDestination: ["hauntedHouse"] };
			const comingFromMergagnan = {
				...mockPlayer,
				getDestinationId: () => 1,
				getPreviousMapId: () => 26
			} as Player;
			expect(getMapTypesDestinationLinks(leaveTheFog, comingFromMergagnan).map(link => link.endMap)).toEqual([26]);
		});
	});

	describe("Combined Requirements", () => {
		it("should validate multiple requirements", async () => {
			// Mock toutes les dépendances pour qu'elles passent
			vi.mocked(PlayerMissionsInfos.getOfPlayer).mockResolvedValue({
				campaignProgression: 3
			} as any);
			vi.mocked(PetEntities.getById).mockResolvedValue({
				typeId: 42
			} as any);
			vi.mocked(PetDataController.instance.getById).mockReturnValue({
				rarity: 3
			} as any);

			const complexOutcome: PossibilityOutcome = {
				requirements: {
					level: { min: 5, max: 15 },
					campaignCurrentMissionId: 3,
					validPetTypeIds: [42],
					petRarity: { min: 2, max: 4 }
				},
				money: 200
			};

			const validOutcomes = await getValidOutcomesForPlayer(
				{ complexOutcome },
				mockPlayer as Player
			);

			expect(validOutcomes).toHaveLength(1);
			expect(validOutcomes[0][0]).toBe("complexOutcome");
		});
	});

	describe("Basic Requirements (existing)", () => {
		it("should validate level requirements", async () => {
			const validOutcomes = await getValidOutcomesForPlayer(
				{ levelRequirement: outcomes.levelRequirement },
				mockPlayer as Player
			);

			expect(validOutcomes).toHaveLength(1);
			expect(validOutcomes[0][0]).toBe("levelRequirement");
		});

		it("should accept outcomes with no requirements", async () => {
			const validOutcomes = await getValidOutcomesForPlayer(
				{ basicOutcome: outcomes.basicOutcome },
				mockPlayer as Player
			);

			expect(validOutcomes).toHaveLength(1);
			expect(validOutcomes[0][0]).toBe("basicOutcome");
		});
	});
	describe("Cooking, material and equipment requirements", () => {
		const isValid = async (requirements: PossibilityOutcome["requirements"]): Promise<boolean> =>
			(await getValidOutcomesForPlayer({ outcome: { requirements } }, mockPlayer as Player)).length === 1;

		beforeEach(() => {
			mockPlayer = {
				...mockPlayer,
				cookingLevel: 40
			} as Partial<Player>;
			vi.mocked(InventorySlots.getPlayerActiveObjects).mockResolvedValue({
				weapon: { item: { tags: [ItemConstants.TAGS.METALLIC, ItemConstants.TAGS.BLUNT] }, itemLevel: 3, itemEnchantmentId: "burnedDamage1" },
				armor: { itemLevel: 0, itemEnchantmentId: null }
			} as any);
			vi.mocked(Materials.getPlayerMaterials).mockResolvedValue([
				{ materialId: 5, quantity: 2 },
				{ materialId: 7, quantity: 1 }
			] as any);
			vi.mocked(MaterialDataController.instance.getById).mockImplementation(id =>
				({ "5": { type: "rope", rarity: 1 }, "7": { type: "wood", rarity: 3 } } as any)[id]);
		});

		it("should check the cooking level", async () => {
			expect(await isValid({ cookingLevel: { min: 40 } })).toBe(true);
			expect(await isValid({ cookingLevel: { min: 41 } })).toBe(false);
		});

		it("should sum the quantity of the materials matching the filters", async () => {
			expect(await isValid({ materials: { type: "rope" } })).toBe(true);
			expect(await isValid({ materials: { type: "rope", quantity: { min: 3 } } })).toBe(false);
			expect(await isValid({ materials: { quantity: { min: 3 } } })).toBe(true);
			expect(await isValid({ materials: { rarity: { min: 3 } } })).toBe(true);
			expect(await isValid({ materials: { ids: [6] } })).toBe(false);
		});

		it("should accept a material requirement asking for none", async () => {
			expect(await isValid({ materials: { type: "metal", quantity: { max: 0 } } })).toBe(true);
			expect(await isValid({ materials: { type: "rope", quantity: { max: 0 } } })).toBe(false);
		});

		it("should check the enchantment of the equipped items", async () => {
			expect(await isValid({ enchantment: {} })).toBe(true);
			expect(await isValid({ enchantment: { types: ["magic"] } })).toBe(true);
			expect(await isValid({ enchantment: { kinds: ["pvpAttack"] } })).toBe(false);
			expect(await isValid({ enchantment: { slot: "armor" } })).toBe(false);
			expect(await isValid({ enchantment: { level: { min: 2 } } })).toBe(false);
		});

		it("should only allow consuming materials the player owns", async () => {
			const consuming = (quantity: number): Promise<unknown[]> => getValidOutcomesForPlayer(
				{ outcome: { consumeMaterials: { type: "rope", quantity } } },
				mockPlayer as Player
			);
			expect(await consuming(2)).toHaveLength(1);
			expect(await consuming(3)).toHaveLength(0);
		});

		it("should only allow consuming several materials when the player owns each of them", async () => {
			const consuming = (woodQuantity: number): Promise<unknown[]> => getValidOutcomesForPlayer(
				{ outcome: { consumeMaterials: [{ type: "rope", quantity: 2 }, { type: "wood", quantity: woodQuantity }] } },
				mockPlayer as Player
			);
			expect(await consuming(1)).toHaveLength(1);
			expect(await consuming(2)).toHaveLength(0);
		});

		it("should consume the most plentiful matching materials first", () => {
			vi.mocked(MaterialDataController.instance.getById).mockImplementation(id =>
				({ "5": { type: "rope", rarity: 1 }, "7": { type: "wood", rarity: 3 }, "8": { type: "rope", rarity: 2 } } as any)[id]);
			const owned = [{ materialId: 5, quantity: 2 }, { materialId: 7, quantity: 9 }, { materialId: 8, quantity: 4 }];
			expect(pickMaterialsToConsume(owned, { type: "rope" }, 5)).toEqual([{ materialId: 8, quantity: 4 }, { materialId: 5, quantity: 1 }]);
			expect(pickMaterialsToConsume(owned, { type: "rope" }, 7)).toEqual([]);
		});

		it("should check the coins the player carries", async () => {
			mockPlayer = { ...mockPlayer, money: 12000 } as Partial<Player>;
			expect(await isValid({ money: { min: 10000 } })).toBe(true);
			expect(await isValid({ money: { min: 50000 } })).toBe(false);
		});

		it("should check the fight energy left in percent, rounded down", async () => {
			mockPlayer = { ...mockPlayer, getRatioCumulativeEnergy: () => 0.499 } as Partial<Player>;
			expect(await isValid({ energyPercent: { max: 49 } })).toBe(true);
			expect(await isValid({ energyPercent: { min: 50 } })).toBe(false);
		});

		it("should check the badges of the player", async () => {
			vi.mocked(PlayerBadgesManager.getOfPlayer).mockResolvedValue([Badge.MASTER_CHEF, Badge.VOTER]);
			expect(await isValid({ badges: [Badge.ANIMAL_LOVER, Badge.MASTER_CHEF] })).toBe(true);
			expect(await isValid({ badges: [Badge.RICH] })).toBe(false);
		});

		it("should check the tags of the equipped weapon", async () => {
			expect(await isValid({ weaponTags: [ItemConstants.TAGS.FIRE, ItemConstants.TAGS.BLUNT] })).toBe(true);
			expect(await isValid({ weaponTags: [ItemConstants.TAGS.RANGED] })).toBe(false);
		});

		it("should check the upgrade level of the equipped weapon and armor", async () => {
			expect(await isValid({ weaponLevel: { min: 3 } })).toBe(true);
			expect(await isValid({ armorLevel: { min: 1 } })).toBe(false);
		});
	});
});
