import {describe, expect, it} from "vitest";
import {CrowniclesPacket, makePacket, PacketContext} from "../../../Lib/src/packets/CrowniclesPacket";
import {
	ErrorBannedPacket, ErrorInternalPacket, ErrorMaintenancePacket, ErrorResetIsNow, ErrorSeasonEndIsNow
} from "../../../Lib/src/packets/commands/ErrorPacket";
import {
	CommandReportEnchantNotEnoughCurrenciesRes, CommandReportItemEnchantedRes, CommandReportRoyalBlacksmithNotEnoughGemsRes
} from "../../../Lib/src/packets/commands/CommandReportPacket";
import {PlayerReceivePetPacket} from "../../../Lib/src/packets/events/PlayerReceivePetPacket";
import {GuildLevelUpPacket} from "../../../Lib/src/packets/events/GuildLevelUpPacket";
import {MissionsExpiredPacket} from "../../../Lib/src/packets/events/MissionsExpiredPacket";
import {PlayerLeavePveIslandPacket} from "../../../Lib/src/packets/events/PlayerLeavePveIslandPacket";
import {GiveFoodToGuildPacket} from "../../../Lib/src/packets/utils/GiveFoodToGuildPacket";
import {NoFoodSpaceInGuildPacket} from "../../../Lib/src/packets/utils/NoFoodSpaceInGuildPacket";
import {getServerTranslator} from "../../src/packets/fromServer/FromServerTranslator";
import "../../src/packets/fromServer/translators/CommandRequirementsServerTranslator";
import "../../src/packets/fromServer/translators/CityServiceServerTranslator";
import "../../src/packets/fromServer/translators/GameNoticeServerTranslator";

const CONTEXT = {keycloakId: "player"} as PacketContext;

async function translated(packet: CrowniclesPacket): Promise<{name: string; packet: object}> {
	const translator = getServerTranslator(packet.constructor.name)!;
	return {name: translator.protoName, packet: await translator.translatorFunc(CONTEXT, packet)};
}

describe("what keeps the game from answering", () => {
	it.each([
		[makePacket(ErrorMaintenancePacket, {}), "maintenance"],
		[makePacket(ErrorResetIsNow, {}), "reset"],
		[makePacket(ErrorSeasonEndIsNow, {}), "seasonEnd"],
		[makePacket(ErrorBannedPacket, {}), "banned"],
		[makePacket(ErrorInternalPacket, {reason: "stack trace"}), "internal"]
	])("is told as a refusal rather than left to time out: $1", async (packet, cause) => {
		const answer = await translated(packet);
		expect(answer).toEqual({name: "CommandRejected", packet: expect.objectContaining({rejection: {type: "unavailable", cause}})});
		expect(JSON.stringify(answer)).not.toContain("stack trace");
	});
});

describe("what a city service answers", () => {
	it("tells an offer that no longer stands", async () => {
		for (const refusal of [makePacket(CommandReportEnchantNotEnoughCurrenciesRes, {missingMoney: 1, missingGems: 0}), makePacket(CommandReportRoyalBlacksmithNotEnoughGemsRes, {missingGems: 2})]) {
			expect(await translated(refusal)).toMatchObject({name: "CityServiceRes", packet: {outcome: {type: "offerChanged"}}});
		}
	});

	it("tells the enchantment just applied", async () => {
		expect(await translated(makePacket(CommandReportItemEnchantedRes, {enchantmentId: "speed1", enchantmentType: "speed"})))
			.toMatchObject({name: "CityServiceRes", packet: {outcome: {type: "enchanted", enchantmentId: "speed1", enchantmentType: "speed"}}});
	});
});

describe("what happens on the side of an action", () => {
	const pet = {petTypeId: 4, petSex: "f" as const, petRarity: 7, noRoomInGuild: false, giveInGuild: false, giveInPlayerInv: false};

	it.each([
		[makePacket(PlayerReceivePetPacket, {...pet, giveInPlayerInv: true}), {type: "petReceived", petTypeId: 4, petSex: "f", petRarity: 7, place: "player"}],
		[makePacket(PlayerReceivePetPacket, {...pet, giveInPlayerInv: true, iridescent: true}), {type: "petReceived", petTypeId: 4, petSex: "f", petRarity: 7, place: "player", iridescent: true}],
		[makePacket(PlayerReceivePetPacket, {...pet, giveInGuild: true}), {type: "petReceived", petTypeId: 4, petSex: "f", petRarity: 7, place: "shelter"}],
		[makePacket(PlayerReceivePetPacket, {...pet, noRoomInGuild: true}), {type: "petReceived", petTypeId: 4, petSex: "f", petRarity: 7, place: "nowhere"}],
		[makePacket(GuildLevelUpPacket, {guildName: "Aurore", level: 12}), {type: "guildLevelUp", guildName: "Aurore", level: 12}],
		[makePacket(MissionsExpiredPacket, {keycloakId: "player", missions: [{}, {}] as never}), {type: "missionsExpired", count: 2}],
		[makePacket(PlayerLeavePveIslandPacket, {moneyLost: 50, guildPointsLost: 3}), {type: "islandFainted", moneyLost: 50, guildPointsLost: 3}],
		[makePacket(GiveFoodToGuildPacket, {quantity: 2, selectedFoodIndex: 0}), {type: "guildFoodReceived", food: "commonFood", quantity: 2}],
		[makePacket(NoFoodSpaceInGuildPacket, {quantity: 2, food: "ultimateFood"}), {type: "guildFoodLost", food: "ultimateFood", quantity: 2}]
	])("reaches the app: $1", async (packet, notice) => {
		expect(await translated(packet as CrowniclesPacket)).toMatchObject({name: "GameNoticeRes", packet: {notice}});
	});
});
