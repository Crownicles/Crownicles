import Player from "../../core/database/game/models/Player";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import {
	generateRandomItem, generateRandomLootEnchantment, generateRandomLootLevel, giveItemToPlayer
} from "../../core/utils/ItemUtils";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { PlayerSmallEvents } from "../../core/database/game/models/PlayerSmallEvent";
import { Maps } from "../../core/maps/Maps";
import { PlayerMissionsInfos } from "../../core/database/game/models/PlayerMissionsInfo";
import PetEntity, { PetEntities } from "../../core/database/game/models/PetEntity";
import { Guild } from "../../core/database/game/models/Guild";
import { storeFoodInGuild } from "../../core/utils/FoodUtils";
import { PetFood } from "../../../../Lib/src/types/PetFood";
import { CommandReportBigEventResultRes } from "../../../../Lib/src/packets/commands/CommandReportPacket";
import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	MapLink, MapLinkDataController
} from "../MapLink";
import { Effect } from "../../../../Lib/src/types/Effect";
import { TravelTime } from "../../core/maps/TravelTime";
import { PetConstants } from "../../../../Lib/src/constants/PetConstants";
import { PossibilityOutcomeCondition } from "./PossibilityOutcomeCondition";
import { BigEventConstants } from "../../../../Lib/src/constants/BigEventConstants";
import { PlayerActiveObjects } from "../../core/database/game/models/PlayerActiveObjects";
import { InventorySlots } from "../../core/database/game/models/InventorySlot";
import { BlessingManager } from "../../core/blessings/BlessingManager";
import {
	creditMoneyUnderLock, MoneyReward
} from "../../core/blessings/MoneyReward";
import {
	asMinutes, minutesToMilliseconds
} from "../../../../Lib/src/utils/TimeUtils";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import {
	consumeOutcomeMaterials, giveOutcomeMaterials, OutcomeMaterialConsumption, OutcomeMaterialQuantity
} from "./OutcomeMaterials";
import {
	isOutcomeValidForPlayer, OutcomeRequirements
} from "./OutcomeRequirements";
import type { OutcomeFight } from "./OutcomeFight";
import { EventTraces } from "./EventTraces";
import { reportExperience } from "../../core/onboarding/OnboardingExperience";
import { cureAffectionUnderLock } from "../../core/alterations/PlayerAlterations";
import { extraDamageOf } from "../../core/alterations/AffectionHealth";
import { ALTERATION_REMEDIES } from "../../../../Lib/src/constants/AlterationConstants";
import {
	buildAffectionNotice, snapshotAffection
} from "../../core/alterations/AffectionSheet";

// Tag of the outcomes offering a feast, which cures like a meal
const BIG_FEAST_TAG = "bigFeast";
import { memorizeLethalAlterationUnderLock } from "../../core/death/LethalAlteration";
import { isAuroraNightOnRoad } from "../../core/sky/SkyZone";

/**
 * Score of the report: the trip, the small events met on the way and the bonus of the outcome, blessing included
 */
async function getOutcomeScore(outcome: PossibilityOutcome, time: number, player: Player): Promise<number> {
	const scoreChange = TravelTime.timeTravelledToScore(minutesToMilliseconds(asMinutes(time)))
		+ await PlayerSmallEvents.calculateCurrentScore(player)
		+ (outcome.bonusPoints ?? 0);
	return Math.round(scoreChange * BlessingManager.getInstance().getScoreMultiplier());
}

/**
 * Credit the score of the report, the one shown with the outcome. The report that kills gives no points, and the
 * score of an outcome that starts a fight is only credited once the player survived it
 * @returns The score shown with the outcome, and the part of it the fight still holds
 */
async function applyOutcomeScore(outcome: PossibilityOutcome, time: number, player: Player, response: CrowniclesPacket[]): Promise<{
	score: number;
	scoreAfterFight: number;
}> {
	if (player.isDead()) {
		return {
			score: 0,
			scoreAfterFight: 0
		};
	}
	const score = await getOutcomeScore(outcome, time, player);
	if (outcome.fight) {
		return {
			score,
			scoreAfterFight: score
		};
	}
	await player.addScore({
		response,
		amount: score,
		reason: NumberChangeReason.BIG_EVENT,
		ignoreBlessing: true
	});
	return {
		score,
		scoreAfterFight: 0
	};
}

async function applyOutcomeExperience(outcome: PossibilityOutcome, player: Player, response: CrowniclesPacket[]): Promise<number> {
	let experienceChange = BigEventConstants.EXPERIENCE.BASE
		+ ((outcome.health ?? 0) > 0 ? BigEventConstants.EXPERIENCE.HEALTH_BONUS : 0)
		+ (outcome.randomItem ? BigEventConstants.EXPERIENCE.RANDOM_ITEM_BONUS : 0)
		+ ((outcome.money ?? 0) > 0 ? BigEventConstants.EXPERIENCE.MONEY_BONUS : 0);
	switch (outcome.effect ?? Effect.NO_EFFECT.id) {
		case Effect.OCCUPIED.id:
			experienceChange -= BigEventConstants.EXPERIENCE.OCCUPIED_PENALTY;
			break;
		case Effect.SLEEPING.id:
		case Effect.STARVING.id:
			experienceChange -= BigEventConstants.EXPERIENCE.SLEEPING_STARVING_PENALTY;
			break;
		case Effect.CONFOUNDED.id:
		case Effect.SOAKED.id:
			experienceChange -= BigEventConstants.EXPERIENCE.CONFOUNDED_PENALTY;
			break;
		case Effect.NO_EFFECT.id:
		case Effect.WELL_FED.id:
			break;
		default:
			experienceChange = 0;
	}
	if ((outcome.health ?? 0) < 0 || outcome.oneshot === true || experienceChange < 0) {
		experienceChange = 0;
	}
	experienceChange += outcome.bonusExperience ?? 0;
	experienceChange = reportExperience(player, experienceChange);
	if (experienceChange !== 0) {
		await player.addExperience({
			amount: experienceChange,
			reason: NumberChangeReason.BIG_EVENT,
			response
		});
		return experienceChange;
	}
	return 0;
}

export type OutcomeEffectResult = Pick<CommandReportBigEventResultRes, "effect" | "affectionNotice">;

/**
 * Apply an affection and the time its outcome also makes the player lose: the affection takes its slot, the lost time
 * the one of the activities. An affection that changes nothing is not told: a feast for a wounded player, a hunger on a
 * full stomach
 */
async function applyOutcomeAffectionUnderLock(affection: Effect, lostTime: number, player: Locked<Player>, response: CrowniclesPacket[]): Promise<OutcomeEffectResult> {
	const previous = snapshotAffection(player);
	if (lostTime > 0) {
		await player.setLastReportWithEffect(lostTime, Effect.OCCUPIED, NumberChangeReason.BIG_EVENT, response);
	}
	await player.setLastReportWithEffect(0, affection, NumberChangeReason.BIG_EVENT, response);
	const affectionNotice = await buildAffectionNotice(player, affection, previous);
	const mayChangeNothing = affection.isBeneficial || player.getAffection()?.isBeneficial;
	if (affectionNotice || !mayChangeNothing) {
		return {
			...affectionNotice ? { affectionNotice } : {},
			effect: {
				time: affection.timeMinutes,
				name: affection.id
			}
		};
	}
	return lostTime > 0
		? {
			effect: {
				time: lostTime,
				name: Effect.OCCUPIED.id
			}
		}
		: {};
}

/**
 * Apply the alteration of the outcome and its lost time. The alteration of the outcome that killed the player is kept
 * for /respawn instead: applied over the death, it would erase it
 */
export async function applyOutcomeEffectUnderLock(outcome: Pick<PossibilityOutcome, "effect" | "lostTime">, player: Locked<Player>, response: CrowniclesPacket[]): Promise<OutcomeEffectResult> {
	const alteration = {
		effect: Effect.getById(outcome.effect ?? Effect.NO_EFFECT.id) ?? Effect.NO_EFFECT,
		lostTime: outcome.lostTime ?? 0
	};
	if (player.isDead()) {
		await memorizeLethalAlterationUnderLock(player, alteration);
		return {};
	}
	if (alteration.effect.isAffection()) {
		return await applyOutcomeAffectionUnderLock(alteration.effect, alteration.lostTime, player, response);
	}
	await player.setLastReportWithEffect(alteration.lostTime, alteration.effect, NumberChangeReason.BIG_EVENT, response);
	if (!outcome.effect) {
		return {};
	}
	return {
		effect: {
			time: player.effectDuration,
			name: alteration.effect.id
		}
	};
}

/**
 * The bed and the feast an outcome offers, tagged or filling the player, cure the affections they cure
 */
async function applyOutcomeRemediesUnderLock(outcome: PossibilityOutcome, player: Locked<Player>, response: CrowniclesPacket[]): Promise<void> {
	const notice = {
		response,
		notify: true
	};
	if (outcome.useBed) {
		await player.markBedUsed(new Date());
		await cureAffectionUnderLock(player, ALTERATION_REMEDIES.BED, notice);
	}
	if (outcome.tags?.includes(BIG_FEAST_TAG) || outcome.effect === Effect.WELL_FED.id) {
		await cureAffectionUnderLock(player, ALTERATION_REMEDIES.MEAL, notice);
	}
}

export type OutcomeHealthResult = Pick<CommandReportBigEventResultRes, "health" | "extraDamage">;

/** Capture the impact of the current affection before the outcome can replace it. */
export async function applyOutcomeHealthUnderLock(health: number | undefined, player: Locked<Player>, response: CrowniclesPacket[]): Promise<OutcomeHealthResult> {
	if (!health) {
		return { health: 0 };
	}
	const change = await player.addHealth({
		amount: health,
		response,
		reason: NumberChangeReason.BIG_EVENT,
		inlineAffectionShare: health < 0
	});
	const extraDamage = extraDamageOf(change);
	return {
		health: change.applied,
		...extraDamage ? { extraDamage } : {}
	};
}

async function applyOutcomeKarma(outcome: PossibilityOutcome, player: Player, response: CrowniclesPacket[]): Promise<void> {
	if (outcome.karma) {
		await player.addKarma(outcome.karma, response, NumberChangeReason.BIG_EVENT);
	}
}

async function applyOutcomeMoneyUnderLock(outcome: PossibilityOutcome, time: number, player: Locked<Player>, response: CrowniclesPacket[]): Promise<MoneyReward> {
	let moneyChange = (outcome.money ?? 0) + Math.round(time / 10 + RandomUtils.crowniclesRandom.integer(0, time / 10 + player.level / 5 - 1));
	if (outcome.money && outcome.money < 0 && moneyChange > 0) {
		moneyChange = Math.floor(outcome.money / 2);
	}
	if (moneyChange === 0) {
		return { money: 0 };
	}
	if (moneyChange < 0 && outcome.tags?.includes(BigEventConstants.MONEY_USAGE_TAG)) {
		const payment = {
			response,
			amount: -moneyChange,
			reason: NumberChangeReason.BIG_EVENT
		};
		await player.spendMoney(payment);
		await player.save();
		return { money: payment.amount ? -payment.amount : 0 };
	}
	const reward = await creditMoneyUnderLock(player, {
		response,
		amount: moneyChange,
		reason: NumberChangeReason.BIG_EVENT
	});
	if (moneyChange < 0) {
		await player.save();
	}
	return reward;
}

function applyOutcomeEnergy(outcome: PossibilityOutcome, player: Player, playerActiveObjects: PlayerActiveObjects): number {
	if (outcome.energy && outcome.energy !== 0) {
		const before = player.getCumulativeEnergy(playerActiveObjects);
		player.addEnergy(outcome.energy, NumberChangeReason.BIG_EVENT, playerActiveObjects);
		return player.getCumulativeEnergy(playerActiveObjects) - before;
	}
	return 0;
}

/**
 * Change the love points of the player's pet and return the change actually applied (blessing and bounds included)
 */
async function applyOutcomePetLoveUnderLock(outcome: PossibilityOutcome, pet: Locked<PetEntity> | null | undefined, player: Player, response: CrowniclesPacket[]): Promise<number> {
	if (!outcome.petLove || !pet) {
		return 0;
	}
	const lovePointsBefore = pet.lovePoints;
	await pet.changeLovePoints({
		player,
		amount: outcome.petLove,
		response,
		reason: NumberChangeReason.BIG_EVENT
	});
	await pet.save({ fields: ["lovePoints"] });
	return pet.lovePoints - lovePointsBefore;
}

/**
 * Give food to the guild of the player. A player without a guild gets nothing: the text of the outcome stays true for them
 */
async function applyOutcomeFoodUnderLock(outcome: PossibilityOutcome, guild: Locked<Guild> | null | undefined, response: CrowniclesPacket[]): Promise<void> {
	if (!outcome.giveFood || !guild) {
		return;
	}
	await storeFoodInGuild(response, guild, {
		food: outcome.giveFood.type,
		quantity: outcome.giveFood.quantity,
		reason: NumberChangeReason.BIG_EVENT
	});
}

async function applyOutcomeGems(outcome: PossibilityOutcome, player: Player): Promise<number> {
	if (outcome.gems && outcome.gems !== 0) {
		const missionInfo = await PlayerMissionsInfos.getOfPlayer(player.id);
		await missionInfo.addGems(outcome.gems, player.keycloakId, NumberChangeReason.BIG_EVENT);
		return outcome.gems;
	}
	return 0;
}

async function applyOutcomeTokens(outcome: PossibilityOutcome, player: Player, response: CrowniclesPacket[]): Promise<number> {
	if (outcome.tokens && outcome.tokens !== 0) {
		const previousTokens = player.tokens;
		await player.addTokens({
			response,
			amount: outcome.tokens,
			reason: NumberChangeReason.BIG_EVENT
		});
		return player.tokens - previousTokens;
	}
	return 0;
}

export async function applyOutcomeRandomItem(
	outcome: { randomItem?: OutcomeRandomItem },
	player: Player,
	context: PacketContext,
	response: CrowniclesPacket[]
): Promise<void> {
	if (!outcome.randomItem) {
		return;
	}
	const item = generateRandomItem({
		itemCategory: outcome.randomItem.category,
		minRarity: outcome.randomItem.rarity?.min,
		maxRarity: outcome.randomItem.rarity?.max
	});
	await giveItemToPlayer(response, context, player, item, {
		canDrinkImmediately: false,
		itemLevel: generateRandomLootLevel(),
		itemEnchantmentId: generateRandomLootEnchantment(item)
	});
}

async function applyOutcomeRandomPet(outcome: PossibilityOutcome, player: Player, response: CrowniclesPacket[]): Promise<void> {
	if (outcome.randomPet) {
		const minRarity = outcome.randomPet.rarity?.min ?? PetConstants.PET_RARITY_RANGE.MIN;
		const maxRarity = outcome.randomPet.rarity?.max ?? PetConstants.PET_RARITY_RANGE.MAX;

		const pet = PetEntities.generateRandomPetEntityNotGuild(minRarity, maxRarity);
		pet.iridescent = await isAuroraNightOnRoad(player);
		await pet.giveToPlayer(player, response);
	}
}

async function applyOutcomeGivePet(outcome: PossibilityOutcome, player: Player, response: CrowniclesPacket[]): Promise<void> {
	if (outcome.givePet) {
		const petId = RandomUtils.crowniclesRandom.pick(outcome.givePet.petIds);
		const sex = RandomUtils.crowniclesRandom.bool() ? PetConstants.SEX.MALE : PetConstants.SEX.FEMALE;
		const pet = PetEntities.createPet(petId, sex, "");
		pet.iridescent = await isAuroraNightOnRoad(player);
		await pet.giveToPlayer(player, response);
	}
}

async function applyOutcomeOneshot(outcome: PossibilityOutcome, player: Player, response: CrowniclesPacket[]): Promise<void> {
	if (outcome.oneshot === true) {
		await player.addHealth({
			amount: -player.getHealthValue(),
			response,
			reason: NumberChangeReason.BIG_EVENT,
			inlineAffectionShare: true,
			uncappedLoss: true
		});
	}
}

function applyOutcomeNextEvent(outcome: PossibilityOutcome, player: Player): void {
	if (outcome.nextEvent) {
		player.nextEvent = outcome.nextEvent;
	}
}

/**
 * The links an outcome can send the player through with its map types. The map the player comes from is left out
 * when the outcome forces no type, or when it avoids it (`avoidPreviousMap`)
 * @param outcome - The outcome sending the player away
 * @param player - The player at the end of their trip
 */
export function getMapTypesDestinationLinks(outcome: PossibilityOutcome, player: Player): MapLink[] {
	const excludesPreviousMap = !outcome.mapTypesDestination || outcome.avoidPreviousMap === true;
	const links = findMapTypesDestinationLinks(outcome, player, excludesPreviousMap);

	// Like the destination menu, an outcome that leaves the previous map out by default goes back there from a dead end
	const allowReturnFromDeadEnd = excludesPreviousMap && outcome.avoidPreviousMap !== true;
	if (links.length === 0 && allowReturnFromDeadEnd) {
		return findMapTypesDestinationLinks(outcome, player, false);
	}
	return links;
}

function findMapTypesDestinationLinks(outcome: PossibilityOutcome, player: Player, excludesPreviousMap: boolean): MapLink[] {
	const {
		mapTypesDestination, mapTypesExcludeDestination
	} = outcome;

	let allowedMapTypes = Maps.getConnectedMapTypes(player, excludesPreviousMap);
	if (mapTypesDestination) {
		allowedMapTypes = allowedMapTypes.filter(mapType => mapTypesDestination.includes(mapType));
	}
	if (mapTypesExcludeDestination) {
		allowedMapTypes = allowedMapTypes.filter(mapType => !mapTypesExcludeDestination.includes(mapType));
	}

	return MapLinkDataController.instance.getMapLinksWithMapTypes(
		allowedMapTypes,
		player.getDestinationId() ?? -1,
		excludesPreviousMap ? player.getPreviousMapId() ?? -1 : -1
	);
}

/**
 * Whether the outcome still has somewhere to send the player: an outcome avoiding the previous map has nowhere to go
 * when its only destination is the map the player comes from
 * @param outcome - The outcome to check
 * @param player - The player at the end of their trip
 */
function hasDestinationLeft(outcome: PossibilityOutcome, player: Player): boolean {
	return outcome.avoidPreviousMap !== true || getMapTypesDestinationLinks(outcome, player).length > 0;
}

function getMapTypesDestinationLink(outcome: PossibilityOutcome, player: Player): MapLink {
	return RandomUtils.crowniclesRandom.pick(getMapTypesDestinationLinks(outcome, player));
}

function getNextMapLink(outcome: PossibilityOutcome, player: Player): MapLink | null {
	if (outcome.mapLink) {
		return MapLinkDataController.instance.getById(outcome.mapLink) ?? null;
	}

	if (outcome.goBackToPreviousMap) {
		const goBackLink = Maps.getGoBackMapLink(player);
		if (goBackLink) {
			return goBackLink;
		}
	}

	if (outcome.mapTypesDestination || outcome.mapTypesExcludeDestination) {
		return getMapTypesDestinationLink(outcome, player);
	}

	return null;
}

/**
 * Tuple representing a possibility outcome keyed by its id alongside its data.
 * Used everywhere outcomes are passed around `Object.entries`-style.
 */
export type PossibilityOutcomeEntry = [string, PossibilityOutcome];

type ApplyOutcome = {
	eventId: number;
	possibilityName: string;
	outcome: PossibilityOutcomeEntry;
	time: number;

	/**
	 * The player's pet, locked with the player when the outcome changes its love points
	 */
	pet?: Locked<PetEntity> | null;

	/**
	 * The player's guild, locked with the player when the outcome gives it food
	 */
	guild?: Locked<Guild> | null;

	/**
	 * The affection that drew the possibility at random instead of the choice of the player
	 */
	randomChoiceAffectionId?: string;
};

/**
 * What an outcome changed beyond its result packet
 */
export type AppliedOutcome = {

	// Link the outcome sends the player through, if any
	newMapLink: MapLink | null;

	// Score shown with an outcome that starts a fight, credited once the player survived it: 0 otherwise
	scoreAfterFight: number;
};

/**
 * Apply a possibility outcome to a player
 * @param possibilityOutcome
 * @param player
 * @param context
 * @param response
 */
export async function applyPossibilityOutcome(possibilityOutcome: ApplyOutcome, player: Locked<Player>, context: PacketContext, response: CrowniclesPacket[]): Promise<AppliedOutcome> {
	const {
		consumeMaterials, giveMaterials
	} = possibilityOutcome.outcome[1];
	const materials = consumeMaterials ? await consumeOutcomeMaterials(consumeMaterials, player) : [];

	// Get player active objects for energy changes
	const playerActiveObjects = await InventorySlots.getPlayerActiveObjects(player.id);

	// The bed and the feast cure first, as the inn and the home bed do: a cured player gets the health of the outcome in full
	await applyOutcomeRemediesUnderLock(possibilityOutcome.outcome[1], player, response);

	// Health and oneshot before the score: the report that kills gives no points
	const healthResult = await applyOutcomeHealthUnderLock(possibilityOutcome.outcome[1].health, player, response);
	await applyOutcomeOneshot(possibilityOutcome.outcome[1], player, response);

	// Score
	const {
		score, scoreAfterFight
	} = await applyOutcomeScore(possibilityOutcome.outcome[1], possibilityOutcome.time, player, response);

	// Money
	const moneyReward = await applyOutcomeMoneyUnderLock(possibilityOutcome.outcome[1], possibilityOutcome.time, player, response);

	// Gems
	const gems = await applyOutcomeGems(possibilityOutcome.outcome[1], player);

	// Tokens
	const tokens = await applyOutcomeTokens(possibilityOutcome.outcome[1], player, response);

	// Experience
	const experience = await applyOutcomeExperience(possibilityOutcome.outcome[1], player, response);

	// Karma
	await applyOutcomeKarma(possibilityOutcome.outcome[1], player, response);

	// Energy
	const energy = applyOutcomeEnergy(possibilityOutcome.outcome[1], player, playerActiveObjects);

	// Effect + lost time
	const alteration = await applyOutcomeEffectUnderLock(possibilityOutcome.outcome[1], player, response);

	// Materials
	if (giveMaterials) {
		materials.push(...await giveOutcomeMaterials(giveMaterials, player, response));
	}

	// Pet love
	const petLove = await applyOutcomePetLoveUnderLock(possibilityOutcome.outcome[1], possibilityOutcome.pet, player, response);

	const packet = makePacket(CommandReportBigEventResultRes, {
		eventId: possibilityOutcome.eventId,
		possibilityId: possibilityOutcome.possibilityName,
		outcomeId: possibilityOutcome.outcome[0],
		score,
		...moneyReward,
		...healthResult,
		energy,
		gems,
		tokens,
		experience,
		...alteration,
		materials,
		...petLove !== 0 ? { petLove } : {},
		...possibilityOutcome.outcome[1].karma ? { karma: possibilityOutcome.outcome[1].karma } : {},
		oneshot: possibilityOutcome.outcome[1].oneshot ?? false,
		...possibilityOutcome.randomChoiceAffectionId ? { randomChoiceAffectionId: possibilityOutcome.randomChoiceAffectionId } : {}
	});

	response.push(packet);

	// Random item
	await applyOutcomeRandomItem(possibilityOutcome.outcome[1], player, context, response);

	// Random pet
	await applyOutcomeRandomPet(possibilityOutcome.outcome[1], player, response);

	// Give pet
	await applyOutcomeGivePet(possibilityOutcome.outcome[1], player, response);

	// Food for the guild
	await applyOutcomeFoodUnderLock(possibilityOutcome.outcome[1], possibilityOutcome.guild, response);

	// Next event
	applyOutcomeNextEvent(possibilityOutcome.outcome[1], player);

	return {
		newMapLink: getNextMapLink(possibilityOutcome.outcome[1], player),
		scoreAfterFight
	};
}

/**
 * Random item given by an outcome, of the given category and rarity range
 */
export type OutcomeRandomItem = {
	category?: number;
	rarity?: {
		min?: number;
		max?: number;
	};
};

/**
 * Pet food given by an outcome to the guild of the player
 */
export type OutcomeFood = {
	type: PetFood;
	quantity: number;
};

export interface PossibilityOutcome {

	condition?: PossibilityOutcomeCondition;

	requirements?: OutcomeRequirements;

	/**
	 * Time lost for the lost time effect
	 */
	lostTime?: number;

	/**
	 * Health lost or won
	 */
	health?: number;

	/**
	 * Karma lost or won
	 */
	karma?: number;

	/**
	 * Love points won or lost by the player's pet, when it is available for the big event
	 */
	petLove?: number;

	/**
	 * Effect to apply
	 */
	effect?: string;

	/**
	 * Money lost or won
	 */
	money?: number;

	/**
	 * Energy lost or won
	 */
	energy?: number;

	/**
	 * Gems lost or won
	 */
	gems?: number;

	/**
	 * Tokens won (reward-like, may push the player above the normal token cap)
	 */
	tokens?: number;

	/**
	 * Bonus experience (will be added to calculated experience)
	 */
	bonusExperience?: number;

	/**
	 * Bonus points (will be added to calculated points)
	 */
	bonusPoints?: number;

	/**
	 * Give a random item
	 */
	randomItem?: OutcomeRandomItem;

	/**
	 * Give a random pet
	 */
	randomPet?: {
		rarity?: {
			min?: number;
			max?: number;
		};
	};

	givePet?: { petIds: number[] };

	/**
	 * Consume this quantity of the player's materials matching the filters, taken from the most plentiful first.
	 * The outcome is only possible when the player owns enough of them.
	 */
	consumeMaterials?: OutcomeMaterialConsumption;

	/**
	 * The player sleeps in a bed (an inn, a host's bed): the outcome is only possible when no bed was used during the cooldown
	 * shared by the home, the apartment and the inn rooms, and it starts that cooldown
	 */
	useBed?: boolean;

	/**
	 * Give this quantity of one random material matching the filters
	 */
	giveMaterials?: OutcomeMaterialQuantity;

	/**
	 * Give pet food to the guild of the player, thrown away when its storage has no room left
	 */
	giveFood?: OutcomeFood;

	/**
	 * One shot the player
	 */
	oneshot?: boolean;

	/**
	 * Forced next event
	 */
	nextEvent?: number;

	/**
	 * Key of the intro variant shown the next times the player gets this event (`introVariants.<key>` in the translations).
	 * The key is logged with the outcome, and the later outcomes of the event keep it until one removes it (`removeIntroVariant`)
	 */
	introVariant?: string;

	/**
	 * Ends the intro variant this occurrence of the event shows: the outcome tells how the trace disappears
	 */
	removeIntroVariant?: boolean;

	/**
	 * Choose a random map type to go in the list
	 */
	mapTypesDestination?: string[];

	/**
	 * Exclude these map types in the destination choice
	 */
	mapTypesExcludeDestination?: string[];

	/**
	 * Forced map link
	 */
	mapLink?: number;

	/**
	 * Send the player back to the map they are coming from. When the U-turn is impossible
	 * (towards a city, through a one way link), `mapTypesDestination` is used instead, so the
	 * outcome must always declare it: the choice is never hidden (#4844).
	 */
	goBackToPreviousMap?: boolean;

	/**
	 * Never send the player back to the map they are coming from: it is left out of `mapTypesDestination`, and the
	 * outcome is hidden from a player coming from its only destination (the troupe giving a lift does not turn back)
	 */
	avoidPreviousMap?: boolean;

	/**
	 * Minutes the player gains on the trip the outcome starts (a lift, a shortcut): the outcomeTimeGain small event tells
	 * it with the `timeGains.<outcome>` text of the possibility and applies it at the first report of that trip. The outcome
	 * forces its destination, so that the trip starts right after it
	 */
	timeGain?: number;

	/**
	 * Force the player to stay in the city after the outcome: the destination
	 * menu is skipped and the player enters the city directly, until they
	 * explicitly leave via the report command. Ignored when a forced map link
	 * is set or when the player is not on a city map location.
	 */
	forceStayInCity?: boolean;

	/**
	 * Prevent the player from staying in the city after the outcome while still
	 * allowing them to choose their next destination.
	 */
	forceLeaveCity?: boolean;

	/**
	 * Fight a monster once the outcome is applied. The next destination is chosen after the fight
	 */
	fight?: OutcomeFight;

	/**
	 * Tags
	 */
	tags?: string[];
}

/**
 * The intro variant the player sees the next time they get the event once the outcome is applied:
 * the one the outcome leaves, otherwise the one this occurrence shows, unless the outcome removes it
 * @param outcome - The outcome the player got
 * @param shownIntroVariant - The intro variant this occurrence of the event shows, if any
 */
export function getIntroVariantAfterOutcome(outcome: PossibilityOutcome, shownIntroVariant?: string): string | undefined {
	if (outcome.introVariant !== undefined) {
		return outcome.introVariant;
	}
	return outcome.removeIntroVariant ? undefined : shownIntroVariant;
}

/**
 * Get the valid outcomes for a player based on their requirements and the player state
 * @param outcomes - The outcomes to filter
 * @param player - The player to check the outcomes against
 * @param traces - The traces the player carries, as read by this occurrence of the event
 */
export async function getValidOutcomesForPlayer(
	outcomes: { [key: string]: PossibilityOutcome },
	player: Player,
	traces: EventTraces = EventTraces.NONE
): Promise<[string, PossibilityOutcome][]> {
	const playerActiveObjects: PlayerActiveObjects = await InventorySlots.getPlayerActiveObjects(player.id);
	const validOutcomes: [string, PossibilityOutcome][] = [];

	for (const [key, outcome] of Object.entries(outcomes)) {
		if (hasDestinationLeft(outcome, player) && await isOutcomeValidForPlayer(outcome, player, playerActiveObjects, traces)) {
			validOutcomes.push([key, outcome]);
		}
	}

	return validOutcomes;
}
