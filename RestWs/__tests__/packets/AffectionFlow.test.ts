import {describe, expect, it} from "vitest";
import {makePacket, PacketContext} from "../../../Lib/src/packets/CrowniclesPacket";
import {PlayerAffectionFallenPacket} from "../../../Lib/src/packets/events/PlayerAffectionFallenPacket";
import {PlayerHealthAffectedPacket} from "../../../Lib/src/packets/events/PlayerHealthAffectedPacket";
import {QuestUpdatedPacket} from "../../../Lib/src/packets/events/QuestUpdatedPacket";
import {
	CommandReportDoctorRes, CommandReportNotaryDebtRepaidRes, CommandReportSetOffPacketReq, CommandReportSetOffRefusedRes,
	CommandReportWakeUpPacketReq, CommandReportWakeUpRes
} from "../../../Lib/src/packets/commands/CommandReportPacket";
import {CommandHelpPacketReq} from "../../../Lib/src/packets/commands/CommandHelpPacket";
import {QuestConstants} from "../../../Lib/src/constants/QuestConstants";
import {SetOffReq, WakeUpReq} from "../../../WsPackets/src/fromClient/ActivityExitReq";
import {HelpReq} from "../../../WsPackets/src/fromClient/HelpReq";
import ReportCommandClientTranslator from "../../src/packets/fromClient/translators/ReportCommandClientTranslator";
import HelpClientTranslator from "../../src/packets/fromClient/translators/HelpClientTranslator";
import AffectionServerTranslator from "../../src/packets/fromServer/translators/AffectionServerTranslator";
import ActivityExitServerTranslator from "../../src/packets/fromServer/translators/ActivityExitServerTranslator";
import CityServiceServerTranslator from "../../src/packets/fromServer/translators/CityServiceServerTranslator";
import {questProgress} from "../../src/packets/fromServer/QuestDisplay";
import {affectionSheet} from "../../src/packets/fromServer/AffectionDisplay";

const CONTEXT: PacketContext = {keycloakId: "authenticated", frontEndOrigin: "websocket", frontEndSubOrigin: "", webSocket: {}};
const SHEET = {
	affectionId: "hypothermia",
	endTime: 1_900_000_000_000,
	pendingTrigger: "eventEnd" as const,
	effects: [],
	inheritedFrom: ["freezing"],
	remedies: [{remedy: "bed" as const, source: "cityInn" as const}, {remedy: "sleep" as const, source: "sleep" as const}]
};

/** Bed and sleep leave something of this fusion: the app tells it on each remedy, and which one is at hand. */
const WIRE_SHEET = {
	...SHEET,
	remedies: [
		{remedy: "bed", source: "cityInn", atHand: true, cure: {}},
		{remedy: "sleep", source: "sleep", cure: {}}
	]
};

function fallen(): PlayerAffectionFallenPacket {
	return makePacket(PlayerAffectionFallenPacket, {
		keycloakId: "private-account", sheet: SHEET, previousAffectionId: "freezing", activity: {id: "sleeping", endTime: 1_900_000_000_000}
	});
}

describe("affections over the WebSocket protocol", () => {
	it("tells what a fallen affection does and what cures it, without the player's identity", async () => {
		const result = await AffectionServerTranslator.fallen(CONTEXT, fallen());
		expect(result.news).toEqual({
			type: "fallen",
			notice: {sheet: WIRE_SHEET, previousAffectionId: "freezing", activity: {id: "sleeping", endTime: 1_900_000_000_000}}
		});
		expect(JSON.stringify(result)).not.toContain("private-account");
	});

	it("marks as somebody else's the health news of a member healed by the player", async () => {
		const packet = makePacket(PlayerHealthAffectedPacket, {
			keycloakId: "another-member", share: {affectionId: "feverish", amount: 4}
		} as never);
		expect((await AffectionServerTranslator.healthAffected(CONTEXT, packet)).self).toBe(false);
		expect((await AffectionServerTranslator.healthAffected({...CONTEXT, keycloakId: "another-member"}, packet)).self).toBe(true);
	});

	it("leaves out the fusions of an affection that replaced none", () => {
		expect(affectionSheet({affectionId: "hurt", endTime: 1, effects: [], remedies: []})).toStrictEqual({
			affectionId: "hurt", endTime: 1, effects: [], remedies: [], easedByHealthPotions: true
		});
	});

	it("turns waking up and setting off into the commands Core expects", async () => {
		expect(await ReportCommandClientTranslator.translateWakeUp(CONTEXT, new WakeUpReq())).toBeInstanceOf(CommandReportWakeUpPacketReq);
		expect(await ReportCommandClientTranslator.translateSetOff(CONTEXT, new SetOffReq())).toBeInstanceOf(CommandReportSetOffPacketReq);
	});

	it("tells the affection an early wake-up brings, and why setting off is refused", async () => {
		const packet = makePacket(CommandReportWakeUpRes, {affection: {id: "tired", endTime: 1_900_000_000_000}, affectionNotice: fallen()} as never);
		const wokeUp = await ActivityExitServerTranslator.wokeUp(CONTEXT, packet);
		expect(wokeUp.outcome).toMatchObject({type: "wokeUp", affection: {id: "tired"}, affectionNotice: {sheet: {affectionId: "hypothermia"}}});
		expect(JSON.stringify(wokeUp)).not.toContain("private-account");
		expect((await ActivityExitServerTranslator.setOffRefused(CONTEXT, makePacket(CommandReportSetOffRefusedRes, {reason: "notSoreFeet"}))).outcome)
			.toEqual({type: "setOffRefused", reason: "notSoreFeet"});
	});
});

describe("city services over the WebSocket protocol", () => {
	it("tells what the doctor gave back and cured", async () => {
		expect((await CityServiceServerTranslator.doctor(CONTEXT, makePacket(CommandReportDoctorRes, {health: 60, moneySpent: 410, curedAffectionId: "injured"}))).outcome)
			.toEqual({type: "doctor", health: 60, moneySpent: 410, curedAffectionId: "injured"});
	});

	it("tells what is left of a debt", async () => {
		expect((await CityServiceServerTranslator.debtRepaid(CONTEXT, makePacket(CommandReportNotaryDebtRepaidRes, {repaid: 200, debt: 120}))).outcome)
			.toEqual({type: "debtRepaid", repaid: 200, debt: 120});
	});
});

describe("quests over the WebSocket protocol", () => {
	it("sends the whole ladder of a step quest with the values the next hint quotes", () => {
		const progress = questProgress(makePacket(QuestUpdatedPacket, {
			keycloakId: "private-account", quest: {questId: "seeds", stepsDone: 1} as never, update: "progressed"
		}).quest);
		expect(progress).toMatchObject({kind: "steps", questId: "seeds", stepsDone: 1, steps: [...QuestConstants.STEPS.seeds]});
	});

	it("says nothing of a next step once the quest is over", () => {
		expect(questProgress({questId: "seeds", stepsDone: QuestConstants.STEPS.seeds.length} as never)).toMatchObject({hintValues: {}});
	});

	it("tells Core the player opened the help", async () => {
		expect(await HelpClientTranslator.translate(CONTEXT, new HelpReq())).toBeInstanceOf(CommandHelpPacketReq);
	});
});
