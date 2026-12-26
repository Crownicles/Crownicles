import {
	describe, expect, it
} from "vitest";
import { readdirSync, readFileSync } from "fs";
import { join } from "path";

/**
 * Every packet travels under the identifier its class declares in `wireName`, never under the
 * class name: the app ships as a minified bundle where class names are mangled, and installed
 * apps outlive any back-end rename.
 *
 * Renaming a class is therefore free, but changing one of these strings breaks every published
 * app. This list is the protocol; a diff on it has to be a deliberate decision.
 */
const WIRE_NAMES = [
	"AppStateReq", "AppStateRes",
	"AdventureHistoryReq", "AdventureHistoryRes",
	"ReportViewReq", "ReportViewRes", "ReportCityActionReq", "ReportCityActionRes", "InnRes",
	"GardenInfoReq", "GardenActionReq", "GardenRes", "GameNoticeRes",
	"CookingMenuReq", "CookingIgniteReq", "CookingReviveReq", "CookingWoodConfirmReq", "CookingCraftReq", "CookingPinReq", "CookingUnpinReq", "CookingSetSpecialtyReq", "CookingRemoveSpecialtyReq", "CookingRes",
	"HomeChestInfoReq", "HomeChestActionReq", "HomePlantTransferReq", "HomeChestRes", "HomePlantTransferRes", "HomePurchaseRes", "HomeBedRes", "ApartmentRentRes", "ItemUpgradeRes", "ItemRecycleRes", "EnchanterDisenchantRes", "BlacksmithEnchantmentTransferRes", "NotEnoughMoneyRes",
	"RespawnReq", "UnlockReq", "UnlockPlayerReq", "PlayerSearchReq", "PlayerSearchRes", "JoinBoatReq", "VersionReq", "PlayerUtilityRes", "VersionRes",
	"MapReq", "MapRes",
	"FightHistoryReq", "FightHistoryRes", "LeagueRewardReq", "LeagueRewardRes", "LeagueInfoReq", "LeagueInfoRes", "TopReq", "TopRes", "TopEmptyRes",
	"BossRecordsReq", "BossRecordsRes", "BossLeaderboardReq", "BossLeaderboardRes",
	"FightReq", "FightResumeReq", "FightResumeRes", "FightIntroductionRes", "FightStatusRes", "FightLogRes", "FightEndRes", "FightRewardRes", "FightMonsterRewardRes", "FightWaitRes", "FightErrorRes", "FriendlyFightReq", "FriendlyFightErrorRes",
	"GuildDomainInfoReq", "GuildDomainInfoRes", "GuildDomainUpgradeReq", "GuildDomainFoodReq", "GuildDomainDepositReq", "GuildDomainRes",
	"GuildInviteReq", "GuildInvitePlayerReq", "GuildPromoteReq", "GuildDemoteReq", "GuildKickReq",
	"GuildDescriptionReq", "GuildLeaveReq",
	"GuildReq", "GuildCreateReq", "GuildStorageReq", "GuildDailyReq", "GuildRes", "GuildStorageRes", "GuildCommandRes",
	"GuildRecruitmentReq", "GuildRecruitmentListReq", "GuildJoinReq",
	"GuildRecruitmentRes", "GuildRecruitmentErrorRes", "GuildRecruitmentListRes", "GuildJoinRes", "GuildJoinErrorRes",
	"PetTransferReq", "PetFreeReq", "PetSellReq", "PetSellToPlayerReq", "GuildShelterReq", "PetManagementRes", "GuildShelterRes", "GuildShelterEmptyRes",
	"PetExpeditionReq",
	"PetExpeditionResolveReq",
	"PetExpeditionRes",
	"PetExpeditionStartedRes",
	"PetExpeditionCancelRes",
	"PetExpeditionRecallRes",
	"PetExpeditionResolveRes",
	"PetExpeditionErrorRes",
	"PetCaressReq",
	"PetCaressRes",
	"PetNickReq",
	"PetNickRes",
	"PetFeedReq",
	"PetFeedRes",
	"RarityReq",
	"RarityRes",
	"BlessingReq",
	"BlessingRes",
	"BlessingActivatedRes",
	"PlayerLevelUpRes",
	"ItemFoundRes",
	"NotificationPreferencesReq",
	"NotificationPreferenceSetReq",
	"NotificationPreferencesRes",
	"PushDeviceRegisterReq",
	"PushDeviceUnregisterReq",
	"PushDeviceRegisteredRes",
	"AppNotificationRes",
	"AppPresenceReq",
	"ClassesReq",
	"ClassesInfoReq",
	"ClassesInfoRes",
	"ClassesRes",
	"ClassesCooldownRes",
	"ClassesCancelRes",
	"DefenseReq",
	"DefenseRes",
	"DefenseNoChoiceRes",
	"DefenseCancelRes",
	"CommandRejected",
	"DailyBonusReq",
	"DailyBonusRes",
	"DailyBonusNoObjectRes",
	"DailyBonusCooldownRes",
	"DailyBonusCancelRes",
	"Blocked",
	"CommandGetCurrentReactionCollectorsReq",
	"CommandGetCurrentReactionCollectorsRes",
	"DrinkCancel",
	"DrinkNoAvailablePotion",
	"DrinkReq",
	"DrinkRes",
	"EquipReq",
	"EquipActionReq",
	"EquipActionRes",
	"EquipNoItemRes",
	"SkyObserveReq",
	"SkyObserveRes",
	"SellReq",
	"SellRes",
	"SellNoItemRes",
	"SellCancelRes",
	"ItemRefusedRes",
	"ShopOutcomeRes",
	"ShopPetCheckupRes",
	"ShopNoPetRes",
	"InventoryReq",
	"InventoryRes",
	"MissionsReq",
	"MissionsRes",
	"MissionsCompletedRes",
	"KingChallengeTierReachedRes",
	"RoyalLetterRes",
	"PetNotFound",
	"PetReq",
	"PetRes",
	"PingReq",
	"PingRes",
	"PlayerNotFound",
	"PlayerProfileReq",
	"ProfileReq",
	"ProfileRes",
	"ReactionCollectorCreation",
	"ReactionCollectorEnded",
	"ReactionCollectorReactReq",
	"ReactionCollectorStop",
	"ReportBigEventResultRes", "ReportBigEventFightResultRes",
	"WakeUpReq", "SetOffReq", "ActivityExitRes", "CityServiceRes",
	"AffectionNewsRes", "DebtRepayableRes", "PlayerDeathRes",
	"QuestUpdatedRes", "HelpReq",
	"DrinkUselessRemedy",
	"ReportPveFightRefusedRes",
	"ReportPveNoMonsterRes",
	"ReportReinforceSailReq",
	"ReportReinforceSailRes",
	"ReportReq",
	"ReportStayInCity",
	"ReportDestinationRes",
	"ReportTokenMerchantBoughtRes",
	"ReportTokenMerchantCannotAffordRes",
	"ReportTokenMerchantCharityAlreadyUsedRes",
	"ReportTokenMerchantCharityRes",
	"ReportTokenMerchantFullRes",
	"ReportTokenMerchantRefusedRes",
	"ReportTokenMerchantTooMuchRes",
	"ReportTravelSummaryRes",
	"ReportUseTokensAcceptedRes",
	"ReportUseTokensRefusedRes",
	"ReportUseTokensReq",
	"SmallEventLotteryLoseRes",
	"SmallEventLotteryNoAnswerRes",
	"SmallEventLotteryPoorRes",
	"SmallEventLotteryWinRes",
	"SmallEventChoiceResultRes",
	"SmallEventResultRes",
	"SmallEventWitchResultRes",
	"TestCommandReq",
	"TestListReq",
	"TestCommandRes",
	"TestListRes"
];

const PACKETS_ROOT = join(__dirname, "../../../WsPackets/src");

const PACKET_DECLARATION = /export class (\w+) extends From(?:Client|Server)Packet \{(?<body>[\s\S]*?)\n\}/g;
const WIRE_NAME_DECLARATION = /static readonly wireName = "([^"]+)"/;

type DeclaredPacket = {
	className: string;
	wireName: string | null;
};

function sourceFiles(directory: string): string[] {
	return readdirSync(directory, { withFileTypes: true })
		.flatMap(entry => (entry.isDirectory()
			? sourceFiles(join(directory, entry.name))
			: [join(directory, entry.name)].filter(file => file.endsWith(".ts"))));
}

function declaredPackets(): DeclaredPacket[] {
	return sourceFiles(PACKETS_ROOT).flatMap(file => {
		const source = readFileSync(file, "utf8");
		return [...source.matchAll(PACKET_DECLARATION)].map(match => ({
			className: match[1],
			wireName: WIRE_NAME_DECLARATION.exec(match.groups!.body)?.[1] ?? null
		}));
	});
}

describe("packet wire names", () => {
	const packets = declaredPackets();

	it("finds the packet classes to check", () => {
		expect(packets.length).toBeGreaterThan(0);
	});

	it("declares an identifier on every packet", () => {
		expect(packets.filter(packet => packet.wireName === null).map(packet => packet.className)).toEqual([]);
	});

	it("never reuses an identifier", () => {
		const names = packets.map(packet => packet.wireName);
		expect(new Set(names).size).toBe(names.length);
	});

	it("matches the frozen protocol", () => {
		expect(packets.map(packet => packet.wireName).sort()).toEqual([...WIRE_NAMES].sort());
	});
});
