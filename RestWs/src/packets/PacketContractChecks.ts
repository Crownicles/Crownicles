import {
	CommandDrinkCancelDrink,
	CommandDrinkNoAvailablePotion,
	CommandDrinkPacketReq,
	CommandDrinkPacketRes
} from "../../../Lib/src/packets/commands/CommandDrinkPacket";
import {
	CommandGetCurrentReactionCollectorsPacket,
	CommandGetCurrentReactionCollectorsPacketRes
} from "../../../Lib/src/packets/commands/CommandGetCurrentReactionCollectorsPacket";
import {
	CommandInventoryPacketReq,
	CommandInventoryPacketRes
} from "../../../Lib/src/packets/commands/CommandInventoryPacket";
import {
	CommandPetPacketReq,
	CommandPetPacketRes
} from "../../../Lib/src/packets/commands/CommandPetPacket";
import {
	CommandPingPacketReq,
	CommandPingPacketRes
} from "../../../Lib/src/packets/commands/CommandPingPacket";
import {
	CommandProfilePacketReq,
	CommandProfilePacketRes
} from "../../../Lib/src/packets/commands/CommandProfilePacket";
import {
	CommandReportPacketReq,
	CommandReportBigEventResultRes,
	CommandReportChooseDestinationRes,
	CommandReportCookingRemoveSpecialtyReq,
	CommandReportCookingSetSpecialtyReq,
	CommandReportBlacksmithEnchantmentTransferRes,
	CommandReportEnchanterDisenchantRes,
	CommandReportStayInCity,
	CommandReportTokenMerchantBoughtRes,
	CommandReportTokenMerchantCannotAffordRes,
	CommandReportTokenMerchantCharityAlreadyUsedRes,
	CommandReportTokenMerchantCharityRes,
	CommandReportTokenMerchantFullRes,
	CommandReportTokenMerchantRefuseRes,
	CommandReportTokenMerchantTooMuchRes,
	CommandReportTravelSummaryRes,
	CommandReportUseTokensAcceptPacketRes,
	CommandReportUseTokensPacketReq,
	CommandReportUseTokensRefusePacketRes
} from "../../../Lib/src/packets/commands/CommandReportPacket";
import {
	ReactionCollectorCreationPacket,
	ReactionCollectorEnded,
	ReactionCollectorReactPacket
} from "../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import {
	SmallEventLotteryLosePacket,
	SmallEventLotteryNoAnswerPacket,
	SmallEventLotteryPoorPacket,
	SmallEventLotteryWinPacket
} from "../../../Lib/src/packets/smallEvents/SmallEventLotteryPacket";
import { ReactionCollectorStopPacket as ReactionCollectorStopPacketWithReason } from "../../../Lib/src/packets/interaction/ReactionCollectorStopPacket";
import { MainItemDetails } from "../../../Lib/src/types/MainItemDetails";
import { Item as LibItem } from "../../../Lib/src/types/Item";
import { MaterialQuantity as LibMaterialQuantity } from "../../../Lib/src/types/MaterialQuantity";
import { OwnedPet as LibOwnedPet } from "../../../Lib/src/types/OwnedPet";
import { SupportItemDetails } from "../../../Lib/src/types/SupportItemDetails";
import { DrinkCancel } from "../../../WsPackets/src/fromServer/drink/DrinkCancel";
import { DrinkNoAvailablePotion } from "../../../WsPackets/src/fromServer/drink/DrinkNoAvailablePotion";
import { DrinkReq } from "../../../WsPackets/src/fromClient/DrinkReq";
import { DrinkRes } from "../../../WsPackets/src/fromServer/drink/DrinkRes";
import { CommandGetCurrentReactionCollectorsReq } from "../../../WsPackets/src/fromClient/GetCurrentReactionCollectorsReq";
import { CommandGetCurrentReactionCollectorsRes } from "../../../WsPackets/src/fromServer/getCurrentReactionCollectors/GetCurrentReactionCollectorsRes";
import { InventoryReq } from "../../../WsPackets/src/fromClient/InventoryReq";
import { InventoryRes } from "../../../WsPackets/src/fromServer/inventory/InventoryRes";
import { PetReq } from "../../../WsPackets/src/fromClient/PetReq";
import { PetRes } from "../../../WsPackets/src/fromServer/pet/PetRes";
import { PingReq } from "../../../WsPackets/src/fromClient/PingReq";
import { PingRes } from "../../../WsPackets/src/fromServer/ping/PingRes";
import { ProfileReq } from "../../../WsPackets/src/fromClient/ProfileReq";
import { ProfileRes } from "../../../WsPackets/src/fromServer/profile/ProfileRes";
import { ReportReq } from "../../../WsPackets/src/fromClient/ReportReq";
import { ReportUseTokensReq } from "../../../WsPackets/src/fromClient/ReportUseTokensReq";
import { ReportTravelSummaryRes } from "../../../WsPackets/src/fromServer/report/ReportTravelSummaryRes";
import { ReportBigEventResultRes } from "../../../WsPackets/src/fromServer/report/ReportBigEventResultRes";
import { ReportStayInCity } from "../../../WsPackets/src/fromServer/report/ReportStayInCity";
import { ReportDestinationRes } from "../../../WsPackets/src/fromServer/report/ReportDestinationRes";
import { EnchanterDisenchantRes } from "../../../WsPackets/src/fromServer/report/EnchanterDisenchantRes";
import { BlacksmithEnchantmentTransferRes } from "../../../WsPackets/src/fromServer/report/BlacksmithEnchantmentTransferRes";
import {
	ReportTokenMerchantBoughtRes,
	ReportTokenMerchantCannotAffordRes,
	ReportTokenMerchantCharityAlreadyUsedRes,
	ReportTokenMerchantCharityRes,
	ReportTokenMerchantFullRes,
	ReportTokenMerchantRefusedRes,
	ReportTokenMerchantTooMuchRes,
	ReportUseTokensAcceptedRes,
	ReportUseTokensRefusedRes
} from "../../../WsPackets/src/fromServer/report/ReportTokenRes";
import {
	SmallEventLotteryLoseRes,
	SmallEventLotteryNoAnswerRes,
	SmallEventLotteryPoorRes,
	SmallEventLotteryWinRes
} from "../../../WsPackets/src/fromServer/smallEvents/SmallEventLotteryRes";
import { ReactionCollectorCreation } from "../../../WsPackets/src/fromServer/common/ReactionCollectorCreation";
import { ReactionCollectorEnded as WireReactionCollectorEnded } from "../../../WsPackets/src/fromServer/common/ReactionCollectorEnded";
import { ReactionCollectorReactReq } from "../../../WsPackets/src/fromClient/ReactionCollectorReactReq";
import { ReactionCollectorStop } from "../../../WsPackets/src/fromServer/common/ReactionCollectorStop";
import { MainItem } from "../../../WsPackets/src/objects/MainItem";
import { Item } from "../../../WsPackets/src/objects/Item";
import { MaterialQuantity } from "../../../WsPackets/src/objects/MaterialQuantity";
import { OwnedPet } from "../../../WsPackets/src/objects/OwnedPet";
import {
	GuildRecruitmentSettings, RecruitingGuild
} from "../../../WsPackets/src/objects/GuildRecruitment";
import {
	GuildRecruitmentSettings as LibGuildRecruitmentSettings, RecruitingGuild as LibRecruitingGuild
} from "../../../Lib/src/types/GuildRecruitment";
import { SupportItem } from "../../../WsPackets/src/objects/SupportItem";
import { ValueAndMax } from "../../../WsPackets/src/objects/ValueAndMax";
import { CommandClassesInfoPacketRes } from "../../../Lib/src/packets/commands/CommandClassesInfoPacket";
import { ReactionCollectorChangeClassDetails } from "../../../Lib/src/packets/interaction/ReactionCollectorChangeClass";
import { ClassStats as LibClassStats } from "../../../Lib/src/types/ClassStats";
import { Scenery as LibScenery } from "../../../Lib/src/types/Biome";
import { Scenery } from "../../../WsPackets/src/objects/Scenery";
import { ClassKind as LibClassKind } from "../../../Lib/src/types/ClassKind";
import { CookingMenuSnapshot } from "../../../Lib/src/types/CookingTypes";
import {
	CookingRemoveSpecialtyReq, CookingSetSpecialtyReq
} from "../../../WsPackets/src/fromClient/CookingReq";
import { CookingMenu } from "../../../WsPackets/src/objects/Cooking";
import { ClassesInfoRes } from "../../../WsPackets/src/fromServer/classes/ClassesInfoRes";
import { KingChallengeTierReachedPacket } from "../../../Lib/src/packets/events/KingChallengeTierReachedPacket";
import {
	KingChallengeProgress as LibKingChallengeProgress, KingChallengeReward as LibKingChallengeReward
} from "../../../Lib/src/types/KingChallenge";
import { KingChallengeTierReachedRes } from "../../../WsPackets/src/fromServer/missions/KingChallengeTierReachedRes";
import {
	KingChallengeProgress, KingChallengeReward
} from "../../../WsPackets/src/objects/KingChallenge";
import {
	AvailableClass, ClassStats, ClassKind
} from "../../../WsPackets/src/objects/ClassDetails";
import {
	CommandDefenseCancelPacketRes, CommandDefenseChangeSuccessPacketRes, CommandDefenseNoChoicePacketRes, CommandDefensePacketReq
} from "../../../Lib/src/packets/commands/CommandDefensePacket";
import { DefenseRecordByAttackerClass } from "../../../Lib/src/types/DefenseRecord";
import { DefenseReq } from "../../../WsPackets/src/fromClient/DefenseReq";
import {
	DefenseCancelRes, DefenseNoChoiceRes, DefenseRes
} from "../../../WsPackets/src/fromServer/defense/DefenseRes";
import { DefenseRecord } from "../../../WsPackets/src/objects/DefenseRecord";
import {
	KingGuardFightStats as LibKingGuardFightStats, KingGuardPersonalRecord as LibKingGuardPersonalRecord
} from "../../../Lib/src/types/KingGuardFightStats";
import {
	KingGuardFightStats, KingGuardPersonalRecord
} from "../../../WsPackets/src/objects/Rankings";

type WireShape<Value> =
	[Value] extends [number] ? "number"
		: [Value] extends [string] ? "string"
			: [Value] extends [boolean] ? "boolean"
				: [Value] extends [readonly (infer Item)[]] ? readonly ["array", WireShape<NonNullable<Item>>]
					: [Value] extends [object] ? { [Key in keyof Value]: WireShape<NonNullable<Value[Key]>> }
						: "unknown";

type IsEqual<Left, Right> =
	(<Type>() => Type extends Left ? 1 : 2) extends
	(<Type>() => Type extends Right ? 1 : 2)
		? (<Type>() => Type extends Right ? 1 : 2) extends
		(<Type>() => Type extends Left ? 1 : 2) ? true : false
		: false;

type Assert<Condition extends true> = Condition;

type WirePacketFields<Packet> = Omit<Packet, "_typeLock">;

type SameKeys<Left, Right> = IsEqual<keyof Left, keyof Right>;

type RenameField<Packet, From extends keyof Packet, To extends PropertyKey> = Omit<Packet, From> & Record<To, Packet[From]>;

type DrinkRequestContract = Assert<IsEqual<WireShape<CommandDrinkPacketReq>, WireShape<WirePacketFields<DrinkReq>>>>;
type InventoryRequestContract = Assert<IsEqual<WireShape<CommandInventoryPacketReq>, WireShape<WirePacketFields<InventoryReq>>>>;
type PetRequestContract = Assert<IsEqual<WireShape<CommandPetPacketReq>, WireShape<WirePacketFields<PetReq>>>>;
type PingRequestContract = Assert<IsEqual<WireShape<CommandPingPacketReq>, WireShape<WirePacketFields<PingReq>>>>;
type ProfileRequestContract = Assert<IsEqual<WireShape<CommandProfilePacketReq>, WireShape<WirePacketFields<ProfileReq>>>>;
type CollectorsRequestContract = Assert<IsEqual<WireShape<CommandGetCurrentReactionCollectorsPacket>, WireShape<WirePacketFields<CommandGetCurrentReactionCollectorsReq>>>>;
type ReportRequestContract = Assert<IsEqual<WireShape<CommandReportPacketReq>, WireShape<WirePacketFields<ReportReq>>>>;
type ReportUseTokensRequestContract = Assert<IsEqual<WireShape<CommandReportUseTokensPacketReq>, WireShape<WirePacketFields<ReportUseTokensReq>>>>;


/** What a health potion eases is a union in Core, flattened on the wire. */
type DrinkResponseContract = Assert<IsEqual<WireShape<Omit<CommandDrinkPacketRes, "relief">>, WireShape<Omit<WirePacketFields<DrinkRes>, "relief">>>>;
type DrinkCancelContract = Assert<IsEqual<WireShape<CommandDrinkCancelDrink>, WireShape<WirePacketFields<DrinkCancel>>>>;
type DrinkUnavailableContract = Assert<IsEqual<WireShape<CommandDrinkNoAvailablePotion>, WireShape<WirePacketFields<DrinkNoAvailablePotion>>>>;
type InventoryResponseContract = Assert<IsEqual<
	WireShape<Omit<CommandInventoryPacketRes, "keycloakId">>,
	WireShape<WirePacketFields<InventoryRes>>
>>;
type PetResponseContract = Assert<IsEqual<
	WireShape<Omit<CommandPetPacketRes, "askedKeycloakId" | "expeditionInProgress">>,
	WireShape<Omit<WirePacketFields<PetRes>, "expeditionInProgress">>
>>;
type PetExpeditionInProgressContract = Assert<IsEqual<
	WireShape<NonNullable<CommandPetPacketRes["expeditionInProgress"]>>,
	WireShape<Omit<NonNullable<PetRes["expeditionInProgress"]>, "riskCategory">>
>>;
type PingResponseContract = Assert<IsEqual<
	WireShape<RenameField<CommandPingPacketRes, "clientTime", "time">>,
	WireShape<WirePacketFields<PingRes>>
>>;
type ProfileResponseContract = Assert<IsEqual<
	WireShape<CommandProfilePacketRes["playerData"]>,
	WireShape<Omit<WirePacketFields<ProfileRes>, "pseudo">>
>>;

/**
 * The app reads the onboarding road from its own packet: the mission sent with the journey is for Discord.
 * The affection sheet gains on the wire what each remedy leaves, which Discord computes itself.
 */
type ReportTravelSummaryContract = Assert<IsEqual<
	WireShape<Omit<CommandReportTravelSummaryRes, "onboardingMission" | "affectionSheet">>,
	WireShape<Omit<WirePacketFields<ReportTravelSummaryRes>, "affectionSheet">>
>>;
type ReportStayInCityContract = Assert<IsEqual<
	WireShape<CommandReportStayInCity>,
	WireShape<WirePacketFields<ReportStayInCity>>
>>;

/** A destination drawn at random carries where it leads: the wire groups it with the affection that drew it. */
type ReportDestinationContract = Assert<IsEqual<
	WireShape<Pick<CommandReportChooseDestinationRes, "cityStayScore">>,
	WireShape<Omit<WirePacketFields<ReportDestinationRes>, "randomDestination" | "unansweredDestination">>
>>;
type EnchanterDisenchantContract = Assert<IsEqual<
	WireShape<CommandReportEnchanterDisenchantRes>,
	WireShape<WirePacketFields<EnchanterDisenchantRes>>
>>;
type BlacksmithEnchantmentTransferContract = Assert<IsEqual<
	WireShape<CommandReportBlacksmithEnchantmentTransferRes>,
	WireShape<WirePacketFields<BlacksmithEnchantmentTransferRes>>
>>;

/** The wire drops what the app does not read, and the affection notice, which names the account of the player in Core. */
type ReportBigEventResultContract = Assert<IsEqual<
	WireShape<Omit<CommandReportBigEventResultRes, "affectionNotice" | "oneshot">>,
	WireShape<Omit<WirePacketFields<ReportBigEventResultRes>, "affectionNotice">>
>>;
type ReportUseTokensAcceptedContract = Assert<IsEqual<
	WireShape<Omit<CommandReportUseTokensAcceptPacketRes, "tokensSpent" | "isArrived">>,
	WireShape<WirePacketFields<ReportUseTokensAcceptedRes>>
>>;
type ReportUseTokensRefusedContract = Assert<IsEqual<
	WireShape<CommandReportUseTokensRefusePacketRes>,
	WireShape<WirePacketFields<ReportUseTokensRefusedRes>>
>>;
type ReportTokenMerchantBoughtContract = Assert<IsEqual<
	WireShape<CommandReportTokenMerchantBoughtRes>,
	WireShape<WirePacketFields<ReportTokenMerchantBoughtRes>>
>>;
type ReportTokenMerchantTooMuchContract = Assert<IsEqual<
	WireShape<CommandReportTokenMerchantTooMuchRes>,
	WireShape<WirePacketFields<ReportTokenMerchantTooMuchRes>>
>>;
type ReportTokenMerchantFullContract = Assert<IsEqual<
	WireShape<CommandReportTokenMerchantFullRes>,
	WireShape<WirePacketFields<ReportTokenMerchantFullRes>>
>>;
type ReportTokenMerchantRefusedContract = Assert<IsEqual<
	WireShape<CommandReportTokenMerchantRefuseRes>,
	WireShape<WirePacketFields<ReportTokenMerchantRefusedRes>>
>>;
type ReportTokenMerchantCannotAffordContract = Assert<IsEqual<
	WireShape<CommandReportTokenMerchantCannotAffordRes>,
	WireShape<WirePacketFields<ReportTokenMerchantCannotAffordRes>>
>>;
type ReportTokenMerchantCharityContract = Assert<IsEqual<
	WireShape<CommandReportTokenMerchantCharityRes>,
	WireShape<WirePacketFields<ReportTokenMerchantCharityRes>>
>>;
type ReportTokenMerchantCharityAlreadyUsedContract = Assert<IsEqual<
	WireShape<CommandReportTokenMerchantCharityAlreadyUsedRes>,
	WireShape<WirePacketFields<ReportTokenMerchantCharityAlreadyUsedRes>>
>>;

/** No text of the lottery depends on the place nor on the equipment of the player: both stay on the server. */
type SmallEventLotteryNoAnswerContract = Assert<IsEqual<
	WireShape<Omit<SmallEventLotteryNoAnswerPacket, "sceneries" | "gear">>,
	WireShape<WirePacketFields<SmallEventLotteryNoAnswerRes>>
>>;
type SmallEventLotteryPoorContract = Assert<IsEqual<
	WireShape<Omit<SmallEventLotteryPoorPacket, "sceneries" | "gear">>,
	WireShape<WirePacketFields<SmallEventLotteryPoorRes>>
>>;
type SmallEventLotteryWinContract = Assert<IsEqual<
	WireShape<Omit<SmallEventLotteryWinPacket, "sceneries" | "gear">>,
	WireShape<WirePacketFields<SmallEventLotteryWinRes>>
>>;
type SmallEventLotteryLoseContract = Assert<IsEqual<
	WireShape<Omit<SmallEventLotteryLosePacket, "sceneries" | "gear">>,
	WireShape<WirePacketFields<SmallEventLotteryLoseRes>>
>>;
type CollectorsResponseKeysContract = Assert<SameKeys<
	CommandGetCurrentReactionCollectorsPacketRes,
	WirePacketFields<CommandGetCurrentReactionCollectorsRes>
>>;
type CollectorCreationKeysContract = Assert<SameKeys<
	Omit<ReactionCollectorCreationPacket, "mainPacket">,
	WirePacketFields<ReactionCollectorCreation>
>>;
type CollectorEndedContract = Assert<IsEqual<
	WireShape<ReactionCollectorEnded>,
	WireShape<WirePacketFields<WireReactionCollectorEnded>>
>>;
type CollectorReactionContract = Assert<IsEqual<
	WireShape<RenameField<Omit<ReactionCollectorReactPacket, "keycloakId">, "id", "collectorId">>,
	WireShape<WirePacketFields<ReactionCollectorReactReq>>
>>;
type CollectorStopContract = Assert<IsEqual<
	WireShape<RenameField<ReactionCollectorStopPacketWithReason, "id", "collectorId">>,
	WireShape<WirePacketFields<ReactionCollectorStop>>
>>;

type MainItemContract = Assert<IsEqual<WireShape<MainItemDetails>, WireShape<MainItem>>>;
type ItemContract = Assert<IsEqual<WireShape<LibItem>, WireShape<Item>>>;
type MainItemStatContract = Assert<IsEqual<WireShape<MainItemDetails["attack"]>, WireShape<MainItem["attack"]>>>;
type MaterialQuantityContract = Assert<IsEqual<WireShape<LibMaterialQuantity>, WireShape<MaterialQuantity>>>;
type OwnedPetContract = Assert<IsEqual<WireShape<LibOwnedPet>, WireShape<OwnedPet>>>;
type SupportItemContract = Assert<IsEqual<WireShape<SupportItemDetails>, WireShape<SupportItem>>>;
type ValueAndMaxContract = Assert<IsEqual<WireShape<CommandProfilePacketRes["playerData"]["health"]>, WireShape<ValueAndMax>>>;
type ClassesInfoContract = Assert<IsEqual<WireShape<CommandClassesInfoPacketRes>, WireShape<WirePacketFields<ClassesInfoRes>>>>;
type AvailableClassContract = Assert<IsEqual<WireShape<ReactionCollectorChangeClassDetails>, WireShape<AvailableClass>>>;
type ClassStatsContract = Assert<IsEqual<WireShape<LibClassStats>, WireShape<ClassStats>>>;

/** The app picks its texts by the name of the scenery: one added to the game has to be known by the wire. */
type SceneryContract = Assert<IsEqual<LibScenery, Scenery>>;
type ClassKindContract = Assert<IsEqual<LibClassKind, ClassKind>>;
type RecruitingGuildContract = Assert<IsEqual<WireShape<LibRecruitingGuild>, WireShape<RecruitingGuild>>>;
type GuildRecruitmentSettingsContract = Assert<IsEqual<WireShape<LibGuildRecruitmentSettings>, WireShape<GuildRecruitmentSettings>>>;
type CookingMenuContract = Assert<IsEqual<WireShape<Omit<CookingMenuSnapshot, "pinnedRecipe">>, WireShape<Omit<CookingMenu, "rules" | "pinnedRecipe">>>>;
type CookingSetSpecialtyRequestContract = Assert<IsEqual<WireShape<CommandReportCookingSetSpecialtyReq>, WireShape<WirePacketFields<CookingSetSpecialtyReq>>>>;
type CookingRemoveSpecialtyRequestContract = Assert<IsEqual<WireShape<CommandReportCookingRemoveSpecialtyReq>, WireShape<WirePacketFields<CookingRemoveSpecialtyReq>>>>;
type DefenseRequestContract = Assert<IsEqual<WireShape<CommandDefensePacketReq>, WireShape<WirePacketFields<DefenseReq>>>>;
type DefenseSuccessContract = Assert<IsEqual<WireShape<CommandDefenseChangeSuccessPacketRes>, WireShape<WirePacketFields<DefenseRes>>>>;
type DefenseNoChoiceContract = Assert<IsEqual<WireShape<CommandDefenseNoChoicePacketRes>, WireShape<WirePacketFields<DefenseNoChoiceRes>>>>;
type DefenseCancelContract = Assert<IsEqual<WireShape<CommandDefenseCancelPacketRes>, WireShape<WirePacketFields<DefenseCancelRes>>>>;
type DefenseRecordContract = Assert<IsEqual<WireShape<DefenseRecordByAttackerClass>, WireShape<DefenseRecord>>>;

// The roll of honour names players by an opaque handle instead of their account: only its other fields keep Core's shape
type KingGuardFightStatsContract = Assert<IsEqual<WireShape<Omit<LibKingGuardFightStats, "leaderboard">>, WireShape<Omit<KingGuardFightStats, "leaderboard">>>>;
type KingGuardPersonalRecordContract = Assert<IsEqual<WireShape<LibKingGuardPersonalRecord>, WireShape<KingGuardPersonalRecord>>>;
type KingChallengeProgressContract = Assert<IsEqual<WireShape<LibKingChallengeProgress>, WireShape<KingChallengeProgress>>>;
type KingChallengeRewardContract = Assert<IsEqual<WireShape<LibKingChallengeReward>, WireShape<KingChallengeReward>>>;

/** The points to the next tier are left out: the missions show the whole ladder, one tap away from the toast. */
type KingChallengeTierReachedContract = Assert<IsEqual<
	WireShape<Omit<KingChallengeTierReachedPacket, "keycloakId" | "pointsToNextTier">>,
	WireShape<Omit<WirePacketFields<KingChallengeTierReachedRes>, "self">>
>>;

export const packetContractChecks: {
	classesInfo: ClassesInfoContract;
	availableClass: AvailableClassContract;
	classStats: ClassStatsContract;
	classKind: ClassKindContract;
	scenery: SceneryContract;
	recruitingGuild: RecruitingGuildContract;
	guildRecruitmentSettings: GuildRecruitmentSettingsContract;
	cookingMenu: CookingMenuContract;
	cookingSetSpecialtyRequest: CookingSetSpecialtyRequestContract;
	cookingRemoveSpecialtyRequest: CookingRemoveSpecialtyRequestContract;
	defenseRequest: DefenseRequestContract;
	defenseSuccess: DefenseSuccessContract;
	defenseNoChoice: DefenseNoChoiceContract;
	defenseCancel: DefenseCancelContract;
	defenseRecord: DefenseRecordContract;
	kingGuardFightStats: KingGuardFightStatsContract;
	kingGuardPersonalRecord: KingGuardPersonalRecordContract;
	kingChallengeProgress: KingChallengeProgressContract;
	kingChallengeReward: KingChallengeRewardContract;
	kingChallengeTierReached: KingChallengeTierReachedContract;
	drinkRequest: DrinkRequestContract;
	inventoryRequest: InventoryRequestContract;
	petRequest: PetRequestContract;
	pingRequest: PingRequestContract;
	profileRequest: ProfileRequestContract;
	collectorsRequest: CollectorsRequestContract;
	reportRequest: ReportRequestContract;
	reportUseTokensRequest: ReportUseTokensRequestContract;
	drinkResponse: DrinkResponseContract;
	drinkCancel: DrinkCancelContract;
	drinkUnavailable: DrinkUnavailableContract;
	inventoryResponse: InventoryResponseContract;
	petResponse: PetResponseContract;
	petExpeditionInProgress: PetExpeditionInProgressContract;
	pingResponse: PingResponseContract;
	profileResponse: ProfileResponseContract;
	reportTravelSummary: ReportTravelSummaryContract;
	reportStayInCity: ReportStayInCityContract;
	reportDestination: ReportDestinationContract;
	enchanterDisenchant: EnchanterDisenchantContract;
	blacksmithEnchantmentTransfer: BlacksmithEnchantmentTransferContract;
	reportBigEventResult: ReportBigEventResultContract;
	reportUseTokensAccepted: ReportUseTokensAcceptedContract;
	reportUseTokensRefused: ReportUseTokensRefusedContract;
	reportTokenMerchantBought: ReportTokenMerchantBoughtContract;
	reportTokenMerchantTooMuch: ReportTokenMerchantTooMuchContract;
	reportTokenMerchantFull: ReportTokenMerchantFullContract;
	reportTokenMerchantRefused: ReportTokenMerchantRefusedContract;
	reportTokenMerchantCannotAfford: ReportTokenMerchantCannotAffordContract;
	reportTokenMerchantCharity: ReportTokenMerchantCharityContract;
	reportTokenMerchantCharityAlreadyUsed: ReportTokenMerchantCharityAlreadyUsedContract;
	smallEventLotteryNoAnswer: SmallEventLotteryNoAnswerContract;
	smallEventLotteryPoor: SmallEventLotteryPoorContract;
	smallEventLotteryWin: SmallEventLotteryWinContract;
	smallEventLotteryLose: SmallEventLotteryLoseContract;
	collectorEnded: CollectorEndedContract;
	collectorReaction: CollectorReactionContract;
	collectorStop: CollectorStopContract;
	collectorsResponseKeys: CollectorsResponseKeysContract;
	collectorCreationKeys: CollectorCreationKeysContract;
	mainItem: MainItemContract;
	item: ItemContract;
	mainItemStat: MainItemStatContract;
	materialQuantity: MaterialQuantityContract;
	ownedPet: OwnedPetContract;
	supportItem: SupportItemContract;
	valueAndMax: ValueAndMaxContract;
} = {
	classesInfo: true,
	availableClass: true,
	classStats: true,
	classKind: true,
	scenery: true,
	recruitingGuild: true,
	guildRecruitmentSettings: true,
	cookingMenu: true,
	cookingSetSpecialtyRequest: true,
	cookingRemoveSpecialtyRequest: true,
	defenseRequest: true,
	defenseSuccess: true,
	defenseNoChoice: true,
	defenseCancel: true,
	defenseRecord: true,
	kingGuardFightStats: true,
	kingGuardPersonalRecord: true,
	kingChallengeProgress: true,
	kingChallengeReward: true,
	kingChallengeTierReached: true,
	drinkRequest: true,
	inventoryRequest: true,
	petRequest: true,
	pingRequest: true,
	profileRequest: true,
	collectorsRequest: true,
	reportRequest: true,
	reportUseTokensRequest: true,
	drinkResponse: true,
	drinkCancel: true,
	drinkUnavailable: true,
	inventoryResponse: true,
	petResponse: true,
	petExpeditionInProgress: true,
	pingResponse: true,
	profileResponse: true,
	reportTravelSummary: true,
	reportStayInCity: true,
	reportDestination: true,
	enchanterDisenchant: true,
	blacksmithEnchantmentTransfer: true,
	reportBigEventResult: true,
	reportUseTokensAccepted: true,
	reportUseTokensRefused: true,
	reportTokenMerchantBought: true,
	reportTokenMerchantTooMuch: true,
	reportTokenMerchantFull: true,
	reportTokenMerchantRefused: true,
	reportTokenMerchantCannotAfford: true,
	reportTokenMerchantCharity: true,
	reportTokenMerchantCharityAlreadyUsed: true,
	smallEventLotteryNoAnswer: true,
	smallEventLotteryPoor: true,
	smallEventLotteryWin: true,
	smallEventLotteryLose: true,
	collectorEnded: true,
	collectorReaction: true,
	collectorStop: true,
	collectorsResponseKeys: true,
	collectorCreationKeys: true,
	mainItem: true,
	item: true,
	mainItemStat: true,
	materialQuantity: true,
	ownedPet: true,
	supportItem: true,
	valueAndMax: true
};
