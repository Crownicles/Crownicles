import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import { LANGUAGE } from "../../../Lib/src/Language";
import { NotificationPacket } from "../../../Lib/src/packets/notifications/NotificationPacket";
import { DailyBonusNotificationPacket } from "../../../Lib/src/packets/notifications/DailyBonusNotificationPacket";
import { EnergyFullNotificationPacket } from "../../../Lib/src/packets/notifications/EnergyFullNotificationPacket";
import { ExpeditionFinishedNotificationPacket } from "../../../Lib/src/packets/notifications/ExpeditionFinishedNotificationPacket";
import { GardenAllPlantsReadyNotificationPacket } from "../../../Lib/src/packets/notifications/GardenAllPlantsReadyNotificationPacket";
import { GardenPlantReadyNotificationPacket } from "../../../Lib/src/packets/notifications/GardenPlantReadyNotificationPacket";
import { GDPRExportCompleteNotificationPacket } from "../../../Lib/src/packets/notifications/GDPRExportCompleteNotificationPacket";
import { GuildDailyNotificationPacket } from "../../../Lib/src/packets/notifications/GuildDailyNotificationPacket";
import { GuildKickNotificationPacket } from "../../../Lib/src/packets/notifications/GuildKickNotificationPacket";
import { GuildStatusChangeNotificationPacket } from "../../../Lib/src/packets/notifications/GuildStatusChangeNotificationPacket";
import { PlayerFreedFromJailNotificationPacket } from "../../../Lib/src/packets/notifications/PlayerFreedFromJailNotificationPacket";
import { PlayerWasAttackedNotificationPacket } from "../../../Lib/src/packets/notifications/PlayerWasAttackedNotificationPacket";
import { ReachDestinationNotificationPacket } from "../../../Lib/src/packets/notifications/ReachDestinationNotificationPacket";
import { RoyalLetterNotificationPacket } from "../../../Lib/src/packets/notifications/RoyalLetterNotificationPacket";
import { NotificationsConfigurations } from "../../src/database/discord/models/NotificationsConfiguration";
import {
	NotificationsTypes, NotificationType
} from "../../src/notifications/NotificationType";
import { NotificationsHandler } from "../../src/notifications/NotificationsHandler";
import { DisplayUtils } from "../../src/utils/DisplayUtils";

const discord = vi.hoisted(() => ({ send: vi.fn().mockResolvedValue(undefined) }));

vi.mock("../../src/bot/CrowniclesShard", () => ({
	keycloakConfig: {},
	crowniclesClient: {
		users: {
			fetch: async () => ({
				id: "123", displayAvatarURL: () => "https://example.com/avatar.png", send: discord.send
			})
		}
	}
}));
vi.mock("../../../Lib/src/keycloak/KeycloakUtils", () => ({
	KeycloakUtils: {
		getUserLanguage: () => "fr",
		getUserByKeycloakId: async () => ({
			payload: { user: { attributes: { discordId: ["123"], language: ["fr"] } } }
		})
	}
}));
vi.mock("../../src/commands/guild/GuildDailyCommand", () => ({
	getCommandGuildDailyRewardPacketString: () => "la récompense du jour"
}));

type NotificationClass = new () => NotificationPacket;

async function process(Packet: NotificationClass, data: object = {}): Promise<void> {
	await NotificationsHandler["_processSingleNotification"]({
		type: Packet.name,
		packet: Object.assign(new Packet(), {
			keycloakId: "player", ...data
		})
	});
}

const sendNotification = vi.spyOn(NotificationsHandler, "sendNotification");

beforeEach(() => {
	vi.clearAllMocks();
	sendNotification.mockResolvedValue(undefined);
	vi.spyOn(NotificationsConfigurations, "getOrRegister").mockResolvedValue({} as never);
	vi.spyOn(DisplayUtils, "getEscapedUsername").mockResolvedValue("Merlin");
	vi.spyOn(DisplayUtils, "getMapLocationDisplay").mockReturnValue("Château Royal");
	vi.spyOn(DisplayUtils, "getPlantDisplay").mockImplementation(plantId => `plante ${plantId}`);
});

describe("standard notifications", () => {
	it.each<[NotificationClass, object, NotificationType, string[]]>([
		[ReachDestinationNotificationPacket, { mapType: "ci", mapId: 1 }, NotificationsTypes.REPORT, ["Château Royal"]],
		[DailyBonusNotificationPacket, {}, NotificationsTypes.DAILY_BONUS, ["bonus journalier est disponible"]],
		[EnergyFullNotificationPacket, {}, NotificationsTypes.ENERGY, ["toute votre énergie"]],
		[GuildDailyNotificationPacket, { keycloakIdOfExecutor: "merlin", reward: {} }, NotificationsTypes.GUILD_DAILY, ["Merlin", "la récompense du jour"]],
		[GuildKickNotificationPacket, { keycloakIdOfExecutor: "merlin", guildName: "Camelot" }, NotificationsTypes.GUILD_KICK, ["Merlin", "exclu", "Camelot"]],
		[GuildStatusChangeNotificationPacket, { guildName: "Camelot", becomeChief: true }, NotificationsTypes.GUILD_STATUS_CHANGE, ["devenu le chef", "Camelot"]],
		[GuildStatusChangeNotificationPacket, { guildName: "Camelot", becomeElder: true }, NotificationsTypes.GUILD_STATUS_CHANGE, ["promu", "Camelot"]],
		[GuildStatusChangeNotificationPacket, { guildName: "Camelot" }, NotificationsTypes.GUILD_STATUS_CHANGE, ["du poste", "Camelot"]],
		[PlayerFreedFromJailNotificationPacket, { freedByPlayerKeycloakId: "merlin" }, NotificationsTypes.PLAYER_FREED_FROM_JAIL, ["Merlin"]],
		[PlayerWasAttackedNotificationPacket, { attackedByPlayerKeycloakId: "merlin" }, NotificationsTypes.FIGHT_CHALLENGE, ["Merlin"]],
		[ExpeditionFinishedNotificationPacket, { petId: 1, petSex: "m", petNickname: "Excalibur" }, NotificationsTypes.PET_EXPEDITION, ["Excalibur", "expédition"]],
		[GardenPlantReadyNotificationPacket, { plantIds: [1, 2] }, NotificationsTypes.GARDEN_PLANT_READY, ["Des plantes", "plante 1, plante 2"]],
		[GardenAllPlantsReadyNotificationPacket, {}, NotificationsTypes.GARDEN_ALL_PLANTS_READY, ["Toutes les plantes"]],
		[RoyalLetterNotificationPacket, {}, NotificationsTypes.ROYAL_LETTER, ["lettre du roi"]]
	])("%o is sent with its own switch and text (%o)", async (Packet, data, type, expectedTexts) => {
		await process(Packet, data);

		expect(sendNotification).toHaveBeenCalledOnce();
		const [, , sentType, content, lng] = sendNotification.mock.calls[0];
		expect(sentType).toBe(type);
		expect(lng).toBe(LANGUAGE.FRENCH);
		for (const text of expectedTexts) {
			expect(content).toContain(text);
		}
	});

	it("sends the result of a GDPR export by DM, whatever the notification settings", async () => {
		await process(GDPRExportCompleteNotificationPacket, { error: "export failed" });

		expect(discord.send).toHaveBeenCalledOnce();
		expect(discord.send.mock.calls[0][0].embeds[0].data.description).toContain("export failed");
		expect(sendNotification).not.toHaveBeenCalled();
	});

	it("rejects a notification of an unknown type", async () => {
		class UnknownNotificationPacket extends NotificationPacket {}

		await expect(process(UnknownNotificationPacket)).rejects.toBe("Unknown notification type: UnknownNotificationPacket");
		expect(sendNotification).not.toHaveBeenCalled();
	});
});
