import {describe, expect, it, vi} from "vitest";
import {makePacket, PacketContext} from "../../../Lib/src/packets/CrowniclesPacket";
import {ReactionCollectorUnlock} from "../../../Lib/src/packets/interaction/ReactionCollectorUnlock";
import {ReactionCollectorJoinBoat} from "../../../Lib/src/packets/interaction/ReactionCollectorJoinBoat";
import {CommandUnlockAcceptPacketRes} from "../../../Lib/src/packets/commands/CommandUnlockPacket";
import {ReactionCollectorRespawn} from "../../../Lib/src/packets/interaction/ReactionCollectorRespawn";
import {CommandRespawnPacketRes, CommandRespawnWaitPacketRes} from "../../../Lib/src/packets/commands/CommandRespawnPacket";
import {RespawnReq, UnlockReq} from "../../../WsPackets/src/fromClient/PlayerUtilityReq";
import PlayerUtilityClientTranslator from "../../src/packets/fromClient/translators/PlayerUtilityClientTranslator";
import PlayerUtilityServerTranslator from "../../src/packets/fromServer/translators/PlayerUtilityServerTranslator";
import {mapCollectorDisplay} from "../../src/packets/fromServer/collectors/CollectorDisplayMapper";
import {mapCollectorCreation} from "../../src/packets/fromServer/collectors/ReactionCollectorMapper";

vi.mock("../../src/packets/fromServer/PlayerDisplay", () => ({resolvePlayerName: vi.fn(async () => "Aventurier")}));
const CONTEXT: PacketContext = {keycloakId: "authenticated", frontEndOrigin: "websocket", frontEndSubOrigin: "", webSocket: {}};
const HYPOTHERMIA = {affectionId: "hypothermia", backgroundEffects: []};
const CHARGES = {lostScore: 97, repairBill: 300, paidMoney: 120, debtAdded: 180, debtErased: 0, debt: 180};

describe("player utility contracts", () => {
	it("shows the server bail price and public target without exposing the account", async () => {
		const result = await mapCollectorDisplay(new ReactionCollectorUnlock("private-prisoner", 321).creationPacket("bail", 1_900_000_000_000), CONTEXT);
		expect(result.data).toEqual({type: "unlockPlayer", data: {price: 321, playerName: "Aventurier"}});
		expect(result.reactions.map(reaction => reaction.type)).toEqual(["accept", "refuse"]);
		expect(JSON.stringify(result)).not.toContain("private-prisoner");
		const success = await PlayerUtilityServerTranslator.unlock(CONTEXT, makePacket(CommandUnlockAcceptPacketRes, {unlockedKeycloakId: "private-prisoner"}));
		expect(success.outcome).toEqual({type: "unlocked", playerName: "Aventurier"});
	});
	it("preserves the boat cost, energy and affection chosen by Core", async () => {
		const result = mapCollectorCreation(new ReactionCollectorJoinBoat(7, {current: 432, max: 500}, HYPOTHERMIA, 64).creationPacket("boat", 1_900_000_000_000));
		expect(result.data).toEqual({type: "joinBoat", data: {price: 7, energy: {current: 432, max: 500}, affection: HYPOTHERMIA, guaranteedScore: 64}});
	});
	it("quotes what leaving the bed early costs, then tells what it really cost", async () => {
		const quote = {...CHARGES, health: 40, maxHealth: 120, fullRecoveryAt: 1_900_000_000_000, alterationId: "injured"};
		expect(mapCollectorCreation(new ReactionCollectorRespawn(quote).creationPacket("respawn", 1_900_000_000_000)).data).toEqual({type: "respawn", data: quote});
		const result = {...CHARGES, health: 40, maxHealth: 120, alteration: {effectId: "injured", duration: 240}};
		expect((await PlayerUtilityServerTranslator.respawn(CONTEXT, makePacket(CommandRespawnPacketRes, {...result, restedHealth: 25}))).outcome).toEqual({type: "respawn", respawn: result});
	});
	it("only asks Core for the terms of the return, never to come back at once", async () => {
		expect(await PlayerUtilityClientTranslator.respawn(CONTEXT, new RespawnReq())).toEqual({previewOnly: true});
	});
	it("tells a player who keeps resting when they are fully back on their feet", async () => {
		const packet = makePacket(CommandRespawnWaitPacketRes, {fullRecoveryAt: 1_900_000_000_000, quoteChanged: true});
		expect((await PlayerUtilityServerTranslator.resting(CONTEXT, packet)).outcome).toEqual({type: "respawnWait", fullRecoveryAt: 1_900_000_000_000, quoteChanged: true});
	});
	it("accepts a rank without trusting a caller-supplied account", async () => {
		const packet = Object.assign(new UnlockReq(), {rank: 42, askedPlayer: {keycloakId: "other"}});
		expect(await PlayerUtilityClientTranslator.unlock(CONTEXT, packet)).toEqual({askedPlayer: {rank: 42}});
		expect(() => PlayerUtilityClientTranslator.unlock(CONTEXT, {...packet, rank: 0})).toThrow("Invalid prisoner rank");
	});
});
