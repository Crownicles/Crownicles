import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportErrorNoMonsterRes,
	CommandReportMonsterRewardRes,
	CommandReportRefusePveFightRes
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { Player } from "../database/game/models/Player";
import { FightController } from "../fights/FightController";
import { FightOvertimeBehavior } from "../fights/FightOvertimeBehavior";
import { PlayerFighter } from "../fights/fighter/PlayerFighter";
import { MonsterFighter } from "../fights/fighter/MonsterFighter";
import {
	Monster, MonsterDataController
} from "../../data/Monster";
import { ClassDataController } from "../../data/Class";
import { MissionsController } from "../missions/MissionsController";
import {
	Guild
} from "../database/game/models/Guild";
import { PVEConstants } from "../../../../Lib/src/constants/PVEConstants";
import {
	Locked, LockedRowNotFoundError, withLockedEntities
} from "../../../../Lib/src/locks/withLockedEntities";
import { GuildConstants } from "../../../../Lib/src/constants/GuildConstants";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { PostFightPetLoveOutcomes } from "../../../../Lib/src/constants/PetConstants";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import { BlockingUtils } from "../utils/BlockingUtils";
import {
	creditMoneyUnderLock, MoneyReward
} from "../blessings/MoneyReward";
import { withLockedPlayerSafe } from "../utils/withLockedPlayerSafe";
import {
	EndCallback, ReactionCollectorInstance
} from "../utils/ReactionsCollector";
import { ReactionCollectorPveFight } from "../../../../Lib/src/packets/interaction/ReactionCollectorPveFight";
import { ReactionCollectorRefuseReaction } from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { Maps } from "../maps/Maps";
import { Effect } from "../../../../Lib/src/types/Effect";
import {
	dateToMs, millisecondsToSeconds
} from "../../../../Lib/src/utils/TimeUtils";
import { crowniclesInstance } from "../../app";
import { InventorySlots } from "../database/game/models/InventorySlot";
import { PlayerActiveObjects } from "../database/game/models/PlayerActiveObjects";
import { chooseDestination } from "./ReportDestinationService";
import { RecipeDiscoveryService } from "../cooking/RecipeDiscoveryService";
import { buildRecipesQuestPackets } from "../quests/CookingRecipesQuest";
import { RecipeDisplayInfo } from "../../../../Lib/src/types/CookingTypes";
import {
	applyMaterialLoot, generateBossLoot, updateCollectMaterialsMission
} from "../utils/MaterialLootUtils";
import { MaterialQuantity } from "../../../../Lib/src/types/MaterialQuantity";
import { LogsPveFightProgressionRequests } from "../database/logs/requests/LogsPveFightProgressionRequests";
import { LogsPveBossRecordsRequests } from "../database/logs/requests/LogsPveBossRecordsRequests";
import { PveBossNewRecord } from "../../../../Lib/src/types/PveBossRecord";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import {
	getLowLevelPveMonsterLevel, getPveBossRole, isLowLevelPlayer
} from "./PveMonsterLevel";
import { LogsQuestRequests } from "../database/logs/requests/LogsQuestRequests";
import { notifyQuestStepCompleted } from "../quests/Quests";
import { QUEST_IDS } from "../../../../Lib/src/constants/QuestConstants";
import PlayerCookingRecipe from "../database/game/models/PlayerCookingRecipe";

/**
 * PVE fight rewards structure
 */
interface PveFightRewards {
	money: number;
	xp: number;
	guildScore: number;
	guildXp: number;
}

/**
 * Guild rewards result
 */
interface GuildRewardsResult {
	guildXp: number;
	guildPoints: number;
}

type PveBossOpponent = {
	id: string;
	level: number;
};
type CreditedPveRewards = GuildRewardsResult & MoneyReward;

/**
 * Handle pet love points change for the winner of a PVE fight
 */
async function handleWinnerPetLovePoints(
	fight: FightController,
	endFightResponse: CrowniclesPacket[]
): Promise<void> {
	if (fight.isADraw()) {
		return;
	}

	const winner = fight.getWinnerFighter();
	const petLoveResult = fight.getPostFightPetLoveChange(winner, PostFightPetLoveOutcomes.WIN);
	if (!petLoveResult || !(winner instanceof PlayerFighter)) {
		return;
	}

	const petEntity = winner.pet;
	if (!petEntity) {
		return;
	}

	await petEntity.changeLovePoints({
		player: winner.player,
		response: endFightResponse,
		amount: petLoveResult.loveChange,
		reason: NumberChangeReason.FIGHT
	});
	await petEntity.save({ fields: ["lovePoints"] });
	fight.petReactionData = {
		keycloakId: winner.player.keycloakId,
		reactionType: petLoveResult.reactionType,
		loveDelta: petLoveResult.loveChange,
		petId: petEntity.typeId,
		petSex: petEntity.sex,
		petNickname: petEntity.nickname
	};
}

/**
 * Handle guild rewards (score + XP) after a PVE fight. The
 * read+mutate+save sequence is wrapped in a Guild row lock so
 * two concurrent PVE rewards from different guild members
 * cannot lose each other's score / XP increments.
 */
async function applyGuildRewards(
	player: Player,
	rewards: PveFightRewards,
	endFightResponse: CrowniclesPacket[]
): Promise<GuildRewardsResult> {
	if (!player.guildId) {
		return {
			guildXp: 0, guildPoints: 0
		};
	}

	const guildId = player.guildId;
	try {
		return await withLockedEntities(
			[Guild.lockKey(guildId)] as const,
			async ([guild]) => {
				await guild.addScore({
					amount: rewards.guildScore, response: endFightResponse, reason: NumberChangeReason.PVE_FIGHT
				});
				await guild.addExperience({
					amount: rewards.guildXp, response: endFightResponse, reason: NumberChangeReason.PVE_FIGHT
				});
				await guild.save();

				return {
					guildXp: guild.level < GuildConstants.MAX_LEVEL ? rewards.guildXp : 0,
					guildPoints: rewards.guildScore
				};
			}
		);
	}
	catch (error) {
		if (error instanceof LockedRowNotFoundError) {
			/*
			 * The guild was destroyed between the fight and the
			 * reward. Surface a no-guild result so the client
			 * still gets a coherent recap packet.
			 */
			return {
				guildXp: 0, guildPoints: 0
			};
		}
		throw error;
	}
}

/**
 * Handle rewards and pet reactions after a PVE fight
 */
async function handlePveFightRewards(
	fight: FightController,
	player: Player,
	rewards: PveFightRewards,
	endFightResponse: CrowniclesPacket[]
): Promise<CreditedPveRewards> {
	await handleWinnerPetLovePoints(fight, endFightResponse);

	const moneyReward = await creditMoneyUnderLock(player, {
		amount: rewards.money,
		reason: NumberChangeReason.PVE_FIGHT,
		response: endFightResponse
	});
	await player.addExperience({
		amount: rewards.xp,
		reason: NumberChangeReason.PVE_FIGHT,
		response: endFightResponse
	});

	return {
		...moneyReward,
		...await applyGuildRewards(player, rewards, endFightResponse)
	};
}

/**
 * Send monster reward packet
 */
function sendMonsterRewardPacket(
	endFightResponse: CrowniclesPacket[],
	rewards: PveFightRewards,
	credited: CreditedPveRewards,
	fight: FightController,
	extras: {
		materialLoot?: MaterialQuantity[];
		discoveredRecipe?: RecipeDisplayInfo;
		bossRecord?: PveBossNewRecord;
	}
): void {
	endFightResponse.push(makePacket(CommandReportMonsterRewardRes, {
		...credited,
		experience: rewards.xp,
		petReaction: fight.petReactionData
			? {
				reactionType: fight.petReactionData.reactionType,
				loveDelta: fight.petReactionData.loveDelta,
				petId: fight.petReactionData.petId,
				petSex: fight.petReactionData.petSex,
				petNickname: fight.petReactionData.petNickname
			}
			: undefined,
		...extras
	}));
}

/**
 * The record a final boss win sets, or null if this class already beat the boss as high; a failed lookup only skips sharing.
 */
export async function finalBossNewRecord(player: Player, monster: PveBossOpponent): Promise<PveBossNewRecord | null> {
	if (!LogsPveBossRecordsRequests.isFinalBossId(monster.id)) {
		return null;
	}
	try {
		const previousLevel = await LogsPveBossRecordsRequests.getBestWinLevel({
			playerKeycloakId: player.keycloakId,
			monsterId: monster.id,
			classId: player.class
		});
		if (previousLevel !== null && previousLevel >= monster.level) {
			return null;
		}
		return {
			monsterId: monster.id,
			monsterLevel: monster.level,
			classId: player.class,
			...previousLevel === null ? {} : { previousLevel }
		};
	}
	catch (error) {
		CrowniclesLogger.errorWithObj("Failed to compare the final boss win with the player's record", error);
		return null;
	}
}

/**
 * Apply the win/draw branch of a PvE boss fight: rewards, material loot, and
 * the related missions / recipe-discovery side effects. Extracted from
 * `doPVEBoss.fightCallback` to keep the callback's cyclomatic complexity low.
 */
const PVE_BOSS_MISSION_IDS = {
	WIN_BOSS: "winBoss",
	WIN_ANY_BOSS_WITH_DIFFERENT_CLASSES: "winAnyBossWithDifferentClasses",
	WIN_BOSS_WITH_DIFFERENT_CLASSES: "winBossWithDifferentClasses"
} as const;
type PveBossMissionId = typeof PVE_BOSS_MISSION_IDS[keyof typeof PVE_BOSS_MISSION_IDS];

type ApplyPveBossWinRewardsCtx = {
	fight: FightController;
	player: Player;
	rewards: ReturnType<Monster["getRewards"]>;
	endFightResponse: CrowniclesPacket[];
	mapId: number;
	monster: Monster;
	monsterLevel: number;
};

/** What a boss win adds to the reward packet: its loot, and on a final boss a recipe and maybe a record. */
async function bossRewardExtras(ctx: ApplyPveBossWinRewardsCtx, materialLoot: MaterialQuantity[], isFinalBoss: boolean): Promise<Parameters<typeof sendMonsterRewardPacket>[4]> {
	const {
		fight, player, mapId, monster, monsterLevel
	} = ctx;
	const bossRecipe = isFinalBoss ? await RecipeDiscoveryService.discoverFromBoss(player, mapId) : null;
	const bossRecord = isFinalBoss && !fight.isADraw()
		? await finalBossNewRecord(player, {
			id: monster.id, level: monsterLevel
		})
		: null;
	return {
		...materialLoot.length > 0 ? { materialLoot } : {},
		...bossRecipe ? { discoveredRecipe: RecipeDiscoveryService.toDisplayInfo(bossRecipe) } : {},
		...bossRecord ? { bossRecord } : {}
	};
}

async function applyPveBossWinRewards(ctx: ApplyPveBossWinRewardsCtx): Promise<void> {
	const {
		fight, player, rewards, endFightResponse, monster
	} = ctx;
	const result = await handlePveFightRewards(fight, player, rewards, endFightResponse);

	// Generate and apply material loot from boss
	const materialLoot = generateBossLoot(monster);
	if (materialLoot.length > 0) {
		await applyMaterialLoot(player.id, materialLoot);
		await updateCollectMaterialsMission(player, endFightResponse, materialLoot);
	}

	const isFinalBoss = Maps.isAtFinalPveBoss(player);
	const recipesKnownBefore = isFinalBoss ? await PlayerCookingRecipe.getDiscoveredRecipeIds(player) : [];
	const extras = await bossRewardExtras(ctx, materialLoot, isFinalBoss);
	sendMonsterRewardPacket(endFightResponse, rewards, result, fight, extras);
	endFightResponse.push(...await buildRecipesQuestPackets(player, recipesKnownBefore, extras.discoveredRecipe ? [extras.discoveredRecipe] : []));
	await MissionsController.update(player, endFightResponse, {
		missionId: PVE_BOSS_MISSION_IDS.WIN_BOSS satisfies PveBossMissionId
	});
	await MissionsController.update(player, endFightResponse, {
		missionId: PVE_BOSS_MISSION_IDS.WIN_ANY_BOSS_WITH_DIFFERENT_CLASSES satisfies PveBossMissionId,
		params: { classId: player.class }
	});

	// Only count final island bosses for the different classes mission
	if (isFinalBoss) {
		await MissionsController.update(player, endFightResponse, {
			missionId: PVE_BOSS_MISSION_IDS.WIN_BOSS_WITH_DIFFERENT_CLASSES satisfies PveBossMissionId,
			params: { classId: player.class }
		});
	}
}

/**
 * Persist the post-fight scalar state under a row-level lock. The inner
 * addMoney / addExperience / MissionsController.update chains in
 * `applyPveBossWinRewards` already committed money / XP / score / missions on
 * freshly-locked rows (PR-H1). The only mutation that survived all those
 * Object.assign(this, newPlayer) calls and still needs to be persisted here
 * is the fight-points-lost / energy-lost scalar — which we re-derive against
 * the freshly-locked instance to avoid lost-update on concurrent writers and
 * to dodge the latent clobber-by-Object.assign on the local `player`.
 */
export async function persistPveBossPostFightUnderLock(
	player: Locked<Player>,
	initialFightPointsLost: number,
	isWinOrDraw: boolean,
	playerActiveObjects: PlayerActiveObjects
): Promise<void> {
	await withLockedPlayerSafe(player, "doPVEBoss post-fight save", async lockedPlayer => {
		if (isWinOrDraw) {
			lockedPlayer.fightPointsLost = initialFightPointsLost;
		}
		else {
			// Make sure the player has no energy left after a loss even if they levelled up
			lockedPlayer.setEnergyLost(
				lockedPlayer.getMaxCumulativeEnergy(playerActiveObjects),
				NumberChangeReason.PVE_FIGHT,
				playerActiveObjects
			);
		}
		await lockedPlayer.save();

		/*
		 * Resync the local instance for `leavePVEIslandIfNoEnergy` below: a mirrored field would leave it
		 * dirty and make its locked money loss reject it (#4829).
		 */
		Object.assign(player, lockedPlayer);
	});
}

async function continueAfterPveBoss(
	player: Player,
	response: CrowniclesPacket[],
	context: PacketContext,
	playerActiveObjects: PlayerActiveObjects
): Promise<void> {
	if (await player.leavePVEIslandIfNoEnergy(response, playerActiveObjects)) {
		return;
	}
	await Maps.stopTravel(player);
	await player.setLastReportWithEffect(
		0,
		Effect.NO_EFFECT,
		NumberChangeReason.BIG_EVENT,
		response
	);
	await chooseDestination(context, player, null, response);
}

/**
 * Compute the level of the boss a player is going to fight: from its ladder against this boss below LOW_LEVEL_PLAYER_THRESHOLD,
 * from the records of its class lineage against it from this level
 */
async function computePveBossLevel(params: {
	player: Player;
	monster: Monster;
	mapId: number;
	seed: number;
}): Promise<number> {
	const {
		player, monster, seed
	} = params;
	const isFinalBoss = Maps.isAtFinalPveBoss(player);
	if (isLowLevelPlayer(player.level)) {
		return getLowLevelPveMonsterLevel({
			ladder: await LogsPveFightProgressionRequests.getBossLadder({
				playerKeycloakId: player.keycloakId,
				monsterId: monster.id
			}),
			playerLevel: player.level,
			seed,
			role: getPveBossRole({
				depth: Maps.getPveIslandDepth(params.mapId),
				isFinal: isFinalBoss
			})
		});
	}
	const monsterLevelBase = await LogsPveFightProgressionRequests.getMonsterLevelBase({
		playerKeycloakId: player.keycloakId,
		monsterId: monster.id,
		classId: player.class
	}) ?? player.level;
	return getPveMonsterLevel(monsterLevelBase, seed, isFinalBoss);
}

/**
 * Do a PVE boss fight
 * @param player
 * @param response
 * @param context
 */
export async function doPVEBoss(
	player: Player,
	response: CrowniclesPacket[],
	context: PacketContext
): Promise<void> {
	// Use a hash of keycloakId rather than the sequential player.id to prevent seed prediction
	const keycloakIdHash = Math.abs(Array.from(player.keycloakId).reduce((hash, char) => (hash << 5) - hash + char.charCodeAt(0) | 0, 0));
	const seed = keycloakIdHash + millisecondsToSeconds(dateToMs(player.startTravelDate));
	const mapId = player.getDestination()!.id;
	const monsterObj = MonsterDataController.instance.getRandomMonster(mapId, seed);
	if (!monsterObj) {
		response.push(makePacket(CommandReportErrorNoMonsterRes, {}));
		await continueAfterPveBoss(
			player,
			response,
			context,
			await InventorySlots.getPlayerActiveObjects(player.id)
		);
		return;
	}
	const playerLevel = player.level;
	const randomLevel = await computePveBossLevel({
		player, monster: monsterObj, mapId, seed
	});

	/**
	 * Handle rewards after the PVE fight completes
	 */
	const fightCallback = async (fight: FightController | null, endFightResponse: CrowniclesPacket[]): Promise<void> => {
		const playerActiveObjects = await InventorySlots.getPlayerActiveObjects(player.id);
		if (fight) {
			const rewards = monsterObj.getRewards(randomLevel);

			const initialFightPointsLost = fight.fightInitiator.getMaxEnergy() - fight.fightInitiator.getEnergy();
			player.fightPointsLost = initialFightPointsLost;

			const isWinOrDraw = fight.isADraw() || fight.getWinnerFighter() instanceof PlayerFighter;

			if (isWinOrDraw) {
				await applyPveBossWinRewards({
					fight,
					player,
					rewards,
					endFightResponse,
					mapId,
					monster: monsterObj,
					monsterLevel: randomLevel
				});
			}

			await persistPveBossPostFightUnderLock(player, initialFightPointsLost, isWinOrDraw, playerActiveObjects);

			// Read before logging the fight, which is not awaited
			const firstIslandFight = await LogsQuestRequests.countPveFights(player.keycloakId) === 0;
			crowniclesInstance?.logsDatabase.logPveFight(fight, playerLevel)
				.then();
			if (firstIslandFight) {
				await notifyQuestStepCompleted(endFightResponse, player, {
					questId: QUEST_IDS.SEALED_LETTER,
					stepId: "fightIslandMonster"
				});
			}
		}

		await continueAfterPveBoss(player, endFightResponse, context, playerActiveObjects);
	};

	const monsterFighter = new MonsterFighter(
		randomLevel,
		monsterObj
	);

	const reactionCollector = new ReactionCollectorPveFight({
		monster: {
			id: monsterObj.id,
			level: randomLevel,
			attack: monsterFighter.getAttack(),
			defense: monsterFighter.getDefense(),
			speed: monsterFighter.getSpeed(),
			energy: monsterFighter.getEnergy()
		},
		mapId
	});

	/**
	 * Handle the end of the PVE fight collector
	 */
	const endCallback: EndCallback = async (collector: ReactionCollectorInstance, response: CrowniclesPacket[]) => {
		const firstReaction = collector.getFirstReaction();
		if (!firstReaction || firstReaction.reaction.type === ReactionCollectorRefuseReaction.name) {
			response.push(makePacket(CommandReportRefusePveFightRes, {}));
			BlockingUtils.unblockPlayer(player.keycloakId, BlockingConstants.REASONS.START_BOSS_FIGHT);
			return;
		}

		const playerFighter = new PlayerFighter(player, ClassDataController.instance.getById(player.class)!);
		await playerFighter.loadStats(true);
		playerFighter.setBaseEnergy(playerFighter.getMaxEnergy() - player.fightPointsLost);

		const fight = new FightController(
			{
				fighter1: playerFighter,
				fighter2: monsterFighter
			},
			{
				overtimeBehavior: FightOvertimeBehavior.INCREASE_DAMAGE_PVE,
				context
			}
		);
		fight.setEndCallback(fightCallback);
		BlockingUtils.unblockPlayer(player.keycloakId, BlockingConstants.REASONS.START_BOSS_FIGHT);
		await fight.startFight(response);
	};

	const packet = new ReactionCollectorInstance(
		reactionCollector,
		context,
		{
			allowedPlayerKeycloakIds: [player.keycloakId],
			time: PVEConstants.COLLECTOR_TIME
		},
		endCallback
	)
		.block(player.keycloakId, BlockingConstants.REASONS.START_BOSS_FIGHT)
		.build();

	response.push(packet);
}

/**
 * Draw the level of a boss of a player from LOW_LEVEL_PLAYER_THRESHOLD around its record against it
 * @param baseLevel
 * @param seed
 * @param isFinalBoss
 */
export function getPveMonsterLevel(baseLevel: number, seed: number, isFinalBoss: boolean): number {
	const randomOffset = isFinalBoss
		? PVEConstants.FINAL_BOSS_MONSTER_LEVEL_RANDOM_OFFSET
		: PVEConstants.NON_FINAL_BOSS_MONSTER_LEVEL_RANDOM_OFFSET;
	const aboveRecordProbability = isFinalBoss
		? PVEConstants.FINAL_BOSS_MONSTER_LEVEL_ABOVE_RECORD_PROBABILITY
		: PVEConstants.NON_FINAL_BOSS_MONSTER_LEVEL_ABOVE_RECORD_PROBABILITY;
	const isAboveRecord = seed % 100 < aboveRecordProbability * 100;
	const offsetRange = isAboveRecord
		? randomOffset.MAX
		: -randomOffset.MIN;
	const offsetStart = isAboveRecord
		? 1
		: randomOffset.MIN;

	return Math.max(
		PVEConstants.HIGH_LEVEL_MIN_MONSTER_LEVEL,
		baseLevel + offsetStart + Math.floor(seed / 100) % offsetRange
	);
}
