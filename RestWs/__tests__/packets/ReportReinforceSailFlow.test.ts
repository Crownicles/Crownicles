import {
	describe, expect, it
} from "vitest";
import {
	CrowniclesPacket, makePacket, PacketContext, PacketLike
} from "../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportReinforceSailAcceptPacketRes, CommandReportReinforceSailPacketReq,
	CommandReportReinforceSailRefusePacketRes, CommandReportReinforceSailUnavailablePacketRes
} from "../../../Lib/src/packets/commands/CommandReportPacket";
import {ReactionCollectorReinforceSail} from "../../../Lib/src/packets/interaction/ReactionCollectorReinforceSail";
import {SAIL_DAMAGES} from "../../../Lib/src/constants/SailConstants";
import {makeFromClientPacket} from "../../../WsPackets/src/MakePackets";
import {ReportReinforceSailReq} from "../../../WsPackets/src/fromClient/ReportReinforceSailReq";
import {GENERIC_REACTION_KINDS, REPORT_COLLECTOR_DATA_KINDS} from "../../../WsPackets/src/fromServer/collectors";
import {getClientTranslator} from "../../src/packets/fromClient/FromClientTranslator";
import ReportCommandClientTranslator from "../../src/packets/fromClient/translators/ReportCommandClientTranslator";
import {getServerTranslator} from "../../src/packets/fromServer/FromServerTranslator";
import {mapCollectorCreation} from "../../src/packets/fromServer/collectors/ReactionCollectorMapper";
import "../../src/packets/fromServer/translators/ReportReinforceSailServerTranslator";

const context: PacketContext = {frontEndOrigin: "test", frontEndSubOrigin: "test", webSocket: {}};

describe("reinforcing the sail over the WebSocket protocol", () => {
	it("turns the request into the command expected by Core", async () => {
		expect(getClientTranslator(ReportReinforceSailReq.name)).toBeDefined();
		expect(await ReportCommandClientTranslator.translateReinforceSail(context, makeFromClientPacket(ReportReinforceSailReq, {})))
			.toBeInstanceOf(CommandReportReinforceSailPacketReq);
	});

	it("names the damage and the materials, the choices in their server order", () => {
		const materials = [{materialId: 12, quantity: 2}];
		expect(mapCollectorCreation(new ReactionCollectorReinforceSail(SAIL_DAMAGES[0], materials).creationPacket("sail", 1_700_000_000_000, false))).toMatchObject({
			data: {type: REPORT_COLLECTOR_DATA_KINDS.REINFORCE_SAIL, data: {damage: SAIL_DAMAGES[0], materials}},
			reactions: [{type: GENERIC_REACTION_KINDS.ACCEPT}, {type: GENERIC_REACTION_KINDS.REFUSE}]
		});
	});

	it.each<[PacketLike<CrowniclesPacket>, object, object]>([
		[CommandReportReinforceSailAcceptPacketRes, {damage: "tear"}, {type: "reinforced", damage: "tear"}],
		[CommandReportReinforceSailRefusePacketRes, {}, {type: "refused"}],
		[CommandReportReinforceSailUnavailablePacketRes, {}, {type: "unavailable"}]
	])("tells the app what %o became", async (packetClass, fields, outcome) => {
		const translator = getServerTranslator(packetClass.name);
		expect(translator).toBeDefined();
		expect(await translator!.translatorFunc(context, makePacket(packetClass, fields))).toMatchObject({outcome});
	});
});
