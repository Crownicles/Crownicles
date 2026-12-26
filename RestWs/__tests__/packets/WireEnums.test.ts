import {SHOP_ITEM_KEYS} from "../../../WsPackets/src/objects/ShopItem";
import {ShopItemType, ShopItemTypeToString} from "../../../Lib/src/constants/LogsConstants";
import {BOSS_RECORD_STORIES, FINAL_BOSS_IDS} from "../../../WsPackets/src/objects/BossArchives";
import {PVE_BOSS_RECORD_STORIES} from "../../../Lib/src/utils/PveBossRecordUtils";
import {FightConstants} from "../../../Lib/src/constants/FightConstants";
import {
	ACTIVITY_EXITS as LibActivityExits, AFFECTION_MINIMUM_DURATION_TRIGGERS as LibAffectionTriggers, ALTERATION_END_CAUSES as LibAlterationEndCauses,
	ALTERATION_REMEDIES as LibAlterationRemedies, COOKED_REMEDIES, SET_OFF_REFUSALS as LibSetOffRefusals
} from "../../../Lib/src/constants/AlterationConstants";
import {REMEDY_SOURCES as LibRemedySources} from "../../../Lib/src/constants/AffectionSheetConstants";
import {HEALTH_ALERTS as LibHealthAlerts} from "../../../Lib/src/constants/RespawnConstants";
import {QUEST_IDS as LibQuestIds, QUEST_UPDATE_KINDS as LibQuestUpdateKinds} from "../../../Lib/src/constants/QuestConstants";
import {GARDENER_ADVICE, SEED_CONDITION_FAILURE, SEED_CONDITION_SUCCESS} from "../../../Lib/src/constants/PlantConstants";
import {
	ACTIVITY_EXITS, AFFECTION_TRIGGERS, ALTERATION_END_CAUSES, ALTERATION_REMEDIES, HEALTH_ALERTS, REMEDY_SOURCES, SET_OFF_REFUSALS
} from "../../../WsPackets/src/objects/Affection";
import {
	ASTEROID_SIZES, AURORA_BANDS, ECLIPSE_BODIES as LibEclipseBodies, ECLIPSE_KINDS as LibEclipseKinds,
	MOON_PHASES as LibMoonPhases, SKY_EVENT_TYPES as LibSkyEventTypes
} from "../../../Lib/src/constants/SkyConstants";
import {
	ASTEROID_SIZE_IDS, ECLIPSE_BODIES, ECLIPSE_KINDS, LIT_AURORA_BANDS, MOON_PHASES, SKY_EVENT_TYPES
} from "../../../WsPackets/src/objects/Sky";
import {KARMA_PRICE_REACTIONS as LibKarmaPriceReactions} from "../../../Lib/src/constants/KarmaConstants";
import {KARMA_PRICE_REACTIONS} from "../../../WsPackets/src/objects/KarmaPriceReaction";
import {SPECIAL_ITEMS as LibSpecialItems} from "../../../Lib/src/types/SpecialItem";
import {SPECIAL_ITEMS} from "../../../WsPackets/src/objects/SpecialItem";
import {QUEST_IDS, QUEST_UPDATE_KINDS} from "../../../WsPackets/src/objects/Quest";
import {ARMOR_LOOKS as LibArmorLooks, WEAPON_LOOKS as LibWeaponLooks} from "../../../Lib/src/types/ShownGear";
import {ARMOR_LOOKS, WEAPON_LOOKS} from "../../../WsPackets/src/objects/ShownGear";
import {PLAYER_SEARCH_OBSTACLES as LibPlayerSearchObstacles, PLAYER_SEARCH_PURPOSES as LibPlayerSearchPurposes} from "../../../Lib/src/constants/PlayerSearchConstants";
import {PLAYER_SEARCH_OBSTACLES, PLAYER_SEARCH_PURPOSES} from "../../../WsPackets/src/objects/PlayerSearch";
import {GARDENER_CONDITION_KEYS} from "../../../WsPackets/src/fromServer/collectors";
import {
	describe, expect, it
} from "vitest";
import {
	ItemNature as LibItemNature, ItemRarity as LibItemRarity, ItemConstants
} from "../../../Lib/src/constants/ItemConstants";
import {PlantId as LibPlantId} from "../../../Lib/src/constants/PlantConstants";
import { ItemNature } from "../../../WsPackets/src/objects/ItemNature";
import { ItemRarity } from "../../../WsPackets/src/objects/ItemRarity";
import {PlantId} from "../../../WsPackets/src/objects/PlantId";
import {EQUIP_ACTIONS, EQUIP_ERRORS} from "../../../WsPackets/src/objects/EquipCategoryData";
import { MissionType as LibMissionType } from "../../../Lib/src/types/CompletedMission";
import { MISSION_TYPES } from "../../../WsPackets/src/objects/Mission";
import { BlessingType as LibBlessingType } from "../../../Lib/src/constants/BlessingConstants";
import { BlessingType } from "../../../WsPackets/src/objects/BlessingType";
import { Badge as LibBadge } from "../../../Lib/src/types/Badge";
import { BADGE_CODES } from "../../../WsPackets/src/objects/Badge";
import {ExpeditionConstants} from "../../../Lib/src/constants/ExpeditionConstants";
import {EXPEDITION_ERRORS, EXPEDITION_FOOD_CAUSES} from "../../../WsPackets/src/objects/PetExpedition";
import { PetFood as LibPetFood } from "../../../Lib/src/types/PetFood";
import { CommandPetFeedResult } from "../../../Lib/src/packets/commands/CommandPetFeedPacket";
import { PetFood, PET_FEED_RESULTS } from "../../../WsPackets/src/objects/PetFood";
import {GuildBuilding as LibGuildBuilding, GUILD_DOMAIN_ERROR} from "../../../Lib/src/constants/GuildDomainConstants";
import {GuildBuilding, GUILD_DOMAIN_ERRORS} from "../../../WsPackets/src/objects/GuildDomain";
import {GUILD_JOIN_ERRORS, GUILD_RECRUITMENT_ERRORS} from "../../../WsPackets/src/objects/GuildRecruitment";
import {
	GUILD_JOIN_ERRORS as LibGuildJoinErrors, GUILD_RECRUITMENT_ERRORS as LibGuildRecruitmentErrors
} from "../../../Lib/src/types/GuildRecruitment";
import {TopDataType as CoreTopDataType} from "../../../Lib/src/types/TopDataType";
import {TopTiming as CoreTopTiming} from "../../../Lib/src/types/TopTimings";
import {EloGameResult as CoreEloGameResult} from "../../../Lib/src/types/EloGameResult";
import {TopDataType, TopTiming, EloGameResult} from "../../../WsPackets/src/objects/Rankings";
import {Effect} from "../../../Lib/src/types/Effect";
import {PLAYER_EFFECTS} from "../../../WsPackets/src/objects/PlayerUtility";
import {HomeConstants} from "../../../Lib/src/constants/HomeConstants";
import {CHEST_ACTIONS, CHEST_ERRORS, PLANT_TRANSFER_ACTIONS, PLANT_TRANSFER_ERRORS} from "../../../WsPackets/src/objects/HomeChest";
import {RecipeType as CoreRecipeType, CookingOutputType as CoreCookingOutputType} from "../../../Lib/src/constants/CookingConstants";
import {CookingCraftErrors as CoreCookingCraftErrors, CookingSpecialtyErrors as CoreCookingSpecialtyErrors} from "../../../Lib/src/types/CookingTypes";
import {RecipeType, CookingOutputType, CookingCraftErrors, CookingSpecialtyErrors} from "../../../WsPackets/src/objects/Cooking";
import {GardenConstants} from "../../../Lib/src/constants/GardenConstants";
import {GardenNoAccessReason} from "../../../Lib/src/packets/commands/CommandGardenPacket";
import {GardenAccessMode} from "../../../Lib/src/types/GardenAccessMode";
import {GARDEN_OPERATIONS as CoreGardenOperations} from "../../../Lib/src/types/Garden";
import {GARDEN_OPERATIONS, GARDEN_ACCESS, GARDEN_NO_ACCESS, GARDEN_ERRORS} from "../../../WsPackets/src/objects/Garden";
import {REPORT_CITY_ACTION_RESULTS as CoreCityActionResults} from "../../../Lib/src/types/ReportView";
import {REPORT_CITY_ACTION_RESULTS} from "../../../WsPackets/src/objects/ReportView";
import {NOTIFICATION_TYPES as LibNotificationTypes} from "../../../Lib/src/types/NotificationPreferences";
import {NOTIFICATION_TYPES} from "../../../WsPackets/src/objects/NotificationPreferences";
import {PUSH_PLATFORMS as LibPushPlatforms} from "../../../Lib/src/types/PushDevices";
import {PUSH_PLATFORMS} from "../../../WsPackets/src/objects/PushDevices";
import {ONBOARDING_TRIALS} from "../../../Lib/src/constants/OnboardingConstants";
import {ONBOARDING_MISSION_IDS, ONBOARDING_TRIAL_IDS} from "../../../WsPackets/src/objects/Onboarding";
import {FRIENDLY_FIGHT_ERRORS as LibFriendlyFightErrors} from "../../../Lib/src/packets/commands/CommandFriendlyFightPacket";
import {FRIENDLY_FIGHT_ERRORS} from "../../../WsPackets/src/objects/Fight";
import {PLANT_RECEPTION_FAILURES as LibPlantReceptionFailures} from "../../../Lib/src/constants/PlantConstants";
import {PLANT_RECEPTION_FAILURES} from "../../../WsPackets/src/fromServer/shop/ShopRes";

/**
 * `WsPackets` is standalone by design, so it redeclares the enums it puts on the wire instead of
 * importing them from `Lib`. Nothing in the type system ties the two together: numeric enums are
 * assignable to each other, so a value reordered in `Lib` would silently change meaning for every
 * installed client. These tests are that missing link.
 */
describe("wire enums mirror their back-end counterpart", () => {
	it("accepts every royal trial and campaign mission sent by Core", () => {
		expect(Object.values(ONBOARDING_TRIAL_IDS)).toEqual(ONBOARDING_TRIALS.map(trial => trial.id));
		for (const mission of ONBOARDING_TRIALS.flatMap(trial => [...trial.missions])) {
			expect(Object.values(ONBOARDING_MISSION_IDS)).toContain(mission);
		}
	});

	it("knows every reason the gardener can give", () => {
		expect([...GARDENER_CONDITION_KEYS].sort()).toEqual(
			[...Object.values(SEED_CONDITION_SUCCESS), ...Object.values(SEED_CONDITION_FAILURE), ...Object.values(GARDENER_ADVICE)].sort()
		);
	});

	it.each([
		["ReportCityActionResults", REPORT_CITY_ACTION_RESULTS, CoreCityActionResults],
		["WeaponLooks", WEAPON_LOOKS, LibWeaponLooks],
		["ArmorLooks", ARMOR_LOOKS, LibArmorLooks],
		["PlayerSearchPurposes", PLAYER_SEARCH_PURPOSES, LibPlayerSearchPurposes],
		["PlayerSearchObstacles", PLAYER_SEARCH_OBSTACLES, LibPlayerSearchObstacles],
		["GardenOperations", GARDEN_OPERATIONS, CoreGardenOperations],
		["GardenAccess", GARDEN_ACCESS, GardenAccessMode],
		["GardenNoAccess", GARDEN_NO_ACCESS, GardenNoAccessReason],
		["GardenErrors", GARDEN_ERRORS, GardenConstants.GARDEN_ERRORS],
		["RecipeType", RecipeType, CoreRecipeType],
		["CookingOutputType", CookingOutputType, CoreCookingOutputType],
		["CookingCraftErrors", CookingCraftErrors, CoreCookingCraftErrors],
		["CookingSpecialtyErrors", CookingSpecialtyErrors, CoreCookingSpecialtyErrors],
		["ChestActions", CHEST_ACTIONS, HomeConstants.CHEST_ACTIONS],
		["ChestErrors", CHEST_ERRORS, HomeConstants.CHEST_ERRORS],
		["PlantTransferActions", PLANT_TRANSFER_ACTIONS, HomeConstants.PLANT_TRANSFER_ACTIONS],
		["PlantTransferErrors", PLANT_TRANSFER_ERRORS, HomeConstants.PLANT_TRANSFER_ERRORS],
		["PlantReceptionFailures", PLANT_RECEPTION_FAILURES, LibPlantReceptionFailures],
		["PlayerEffects", PLAYER_EFFECTS, {DEAD: Effect.DEAD.id, NOT_STARTED: Effect.NOT_STARTED.id, OCCUPIED: Effect.OCCUPIED.id, JAILED: Effect.JAILED.id}],
		["TopDataType", TopDataType, CoreTopDataType],
		["TopTiming", TopTiming, CoreTopTiming],
		["EloGameResult", EloGameResult, CoreEloGameResult],
		["GuildBuilding", GuildBuilding, LibGuildBuilding],
		["GuildDomainError", GUILD_DOMAIN_ERRORS, GUILD_DOMAIN_ERROR],
		["GuildJoinErrors", GUILD_JOIN_ERRORS, LibGuildJoinErrors],
		["GuildRecruitmentErrors", GUILD_RECRUITMENT_ERRORS, LibGuildRecruitmentErrors],
		["ItemNature", ItemNature, LibItemNature],
		["ItemRarity", ItemRarity, LibItemRarity],
		["PlantId", PlantId, LibPlantId],
		["MissionType", MISSION_TYPES, LibMissionType],
		["BlessingType", BlessingType, LibBlessingType],
		["Badge", BADGE_CODES, LibBadge],
		["ExpeditionErrors", EXPEDITION_ERRORS, ExpeditionConstants.ERROR_CODES],
		["ExpeditionFoodCauses", EXPEDITION_FOOD_CAUSES, ExpeditionConstants.INSUFFICIENT_FOOD_CAUSES],
		["PetFood", PetFood, LibPetFood],
		["PetFeedResult", PET_FEED_RESULTS, CommandPetFeedResult],
		["EquipAction", EQUIP_ACTIONS, ItemConstants.EQUIP_ACTIONS],
		["EquipError", EQUIP_ERRORS, ItemConstants.EQUIP_ERRORS],
		["NotificationTypes", NOTIFICATION_TYPES, LibNotificationTypes],
		["PushPlatforms", PUSH_PLATFORMS, LibPushPlatforms],
		["FriendlyFightErrors", FRIENDLY_FIGHT_ERRORS, LibFriendlyFightErrors],
		["AlterationRemedies", ALTERATION_REMEDIES, {...LibAlterationRemedies, ...COOKED_REMEDIES}],
		["RemedySources", REMEDY_SOURCES, LibRemedySources],
		["AlterationEndCauses", ALTERATION_END_CAUSES, LibAlterationEndCauses],
		["ActivityExits", ACTIVITY_EXITS, LibActivityExits],
		["AffectionTriggers", AFFECTION_TRIGGERS, LibAffectionTriggers],
		["SetOffRefusals", SET_OFF_REFUSALS, LibSetOffRefusals],
		["HealthAlerts", HEALTH_ALERTS, LibHealthAlerts],
		["SkyEventTypes", SKY_EVENT_TYPES, LibSkyEventTypes],
		["EclipseBodies", ECLIPSE_BODIES, LibEclipseBodies],
		["EclipseKinds", ECLIPSE_KINDS, LibEclipseKinds],
		["MoonPhases", MOON_PHASES, LibMoonPhases],
		["AsteroidSizes", ASTEROID_SIZE_IDS, ASTEROID_SIZES.map(size => size.id)],
		["LitAuroraBands", LIT_AURORA_BANDS, Object.values(AURORA_BANDS).filter(band => band !== AURORA_BANDS.NONE)],
		["KarmaPriceReactions", KARMA_PRICE_REACTIONS, LibKarmaPriceReactions],
		["SpecialItems", SPECIAL_ITEMS, LibSpecialItems],
		["QuestIds", QUEST_IDS, LibQuestIds],
		["QuestUpdateKinds", QUEST_UPDATE_KINDS, LibQuestUpdateKinds],
		["FinalBossIds", FINAL_BOSS_IDS, FightConstants.FINAL_BOSS_MONSTER_IDS],
		["BossRecordStories", BOSS_RECORD_STORIES, PVE_BOSS_RECORD_STORIES]
	])("%s has the same members in the same order", (_name, wireEnum, libEnum) => {
		expect(wireEnum).toStrictEqual(libEnum);
	});
});

describe("shop items named by the app", () => {
	it("follow the order of ShopItemType, which only travels as a number", () => {
		const items = Object.values(ShopItemType).filter((value): value is ShopItemType => typeof value === "number");
		expect([...SHOP_ITEM_KEYS]).toEqual(items.map(item => ShopItemTypeToString[item]));
	});
});
