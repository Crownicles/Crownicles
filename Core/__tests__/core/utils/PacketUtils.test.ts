import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import { PacketUtils } from "../../../src/core/utils/PacketUtils";
import { mqttClient } from "../../../src/mqttClient";
import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { PlayerAlterationEndedPacket } from "../../../../Lib/src/packets/events/PlayerAlterationEndedPacket";
import { PlayerHealthAffectedPacket } from "../../../../Lib/src/packets/events/PlayerHealthAffectedPacket";
import { ALTERATION_END_CAUSES } from "../../../../Lib/src/constants/AlterationConstants";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import { PlayerDeathPacket } from "../../../../Lib/src/packets/events/PlayerDeathPacket";
import { PlayerDebtRepayablePacket } from "../../../../Lib/src/packets/events/PlayerDebtRepayablePacket";
import {
	CommandReportBigEventFightResultRes, CommandReportBigEventResultRes
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { PlayerLevelUpPacket } from "../../../../Lib/src/packets/events/PlayerLevelUpPacket";
import { PlayerLeavePveIslandPacket } from "../../../../Lib/src/packets/events/PlayerLeavePveIslandPacket";
import { ErrorInternalPacket } from "../../../../Lib/src/packets/commands/ErrorPacket";

const context = { discord: { shardId: 0 } } as PacketContext;

function getSentPacketNames(publishSpy: ReturnType<typeof vi.spyOn>): string[] {
	const payload = JSON.parse(publishSpy.mock.calls[0][1] as string) as {
		packets: { name: string }[];
	};
	return payload.packets.map(packet => packet.name);
}

describe("PacketUtils.sendPackets", () => {
	beforeEach(() => {
		vi.spyOn(CrowniclesLogger, "debug")
			.mockImplementation(() => {});
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it.each([CommandReportBigEventResultRes, CommandReportBigEventFightResultRes])("includes the crossing in the %s journal only", Result => {
		const publishSpy = vi.spyOn(mqttClient, "publish")
			.mockImplementation(() => mqttClient);
		PacketUtils.sendPackets({
			...context, keycloakId: "hero"
		}, [
			new Result(),
			makePacket(PlayerDebtRepayablePacket, { keycloakId: "hero" })
		]);
		expect(getSentPacketNames(publishSpy)).toEqual([Result.name]);
		expect(JSON.parse(publishSpy.mock.calls[0][1] as string).packets[0].packet.debtNowRepayable).toBe(true);
	});

	it("places only the credited recipient's notice after the action, before death", () => {
		const publishSpy = vi.spyOn(mqttClient, "publish")
			.mockImplementation(() => mqttClient);
		PacketUtils.sendPackets({
			...context, keycloakId: "hero"
		}, [
			makePacket(PlayerDebtRepayablePacket, { keycloakId: "other" }),
			makePacket(PlayerDebtRepayablePacket, { keycloakId: "hero" }),
			new PlayerDeathPacket(),
			new PlayerLevelUpPacket()
		]);
		expect(getSentPacketNames(publishSpy)).toEqual(["PlayerLevelUpPacket", "PlayerDebtRepayablePacket", "PlayerDeathPacket"]);
		expect(publishSpy.mock.calls[0][1]).not.toContain("other");
	});

	it("sends the death packet last so the narration is not cut in half", () => {
		const publishSpy = vi.spyOn(mqttClient, "publish")
			.mockImplementation(() => mqttClient);
		const packets: CrowniclesPacket[] = [
			new PlayerDeathPacket(),
			new PlayerLevelUpPacket()
		];

		PacketUtils.sendPackets(context, packets);

		expect(getSentPacketNames(publishSpy)).toStrictEqual(["PlayerLevelUpPacket", "PlayerDeathPacket"]);
	});

	it("tells what an action did to the alterations after its message, and a natural end where it happened", () => {
		const publishSpy = vi.spyOn(mqttClient, "publish")
			.mockImplementation(() => mqttClient);
		const packets: CrowniclesPacket[] = [
			makePacket(PlayerAlterationEndedPacket, {
				keycloakId: "k", alterationId: "hurt", cause: ALTERATION_END_CAUSES.NATURAL
			}),
			makePacket(PlayerHealthAffectedPacket, {
				keycloakId: "k",
				share: {
					affectionId: "hurt", nominal: -10, affected: -15
				}
			}),
			makePacket(PlayerAlterationEndedPacket, {
				keycloakId: "k", alterationId: "sick", cause: ALTERATION_END_CAUSES.BED
			}),
			new PlayerDeathPacket(),
			new PlayerLevelUpPacket()
		];

		PacketUtils.sendPackets(context, packets);

		expect(getSentPacketNames(publishSpy)).toStrictEqual([
			"PlayerAlterationEndedPacket",
			"PlayerLevelUpPacket",
			"PlayerHealthAffectedPacket",
			"PlayerAlterationEndedPacket",
			"PlayerDeathPacket"
		]);
	});

	it("keeps the original order when nobody died", () => {
		const publishSpy = vi.spyOn(mqttClient, "publish")
			.mockImplementation(() => mqttClient);
		const packets: CrowniclesPacket[] = [
			new PlayerLevelUpPacket(),
			new PlayerLeavePveIslandPacket()
		];

		PacketUtils.sendPackets(context, packets);

		expect(getSentPacketNames(publishSpy)).toStrictEqual(["PlayerLevelUpPacket", "PlayerLeavePveIslandPacket"]);
	});
});

describe("PacketUtils.pushInternalError", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("sends the reason to the player but never the caught exception", () => {
		vi.spyOn(CrowniclesLogger, "errorWithObj")
			.mockImplementation(() => {});
		const response: CrowniclesPacket[] = [];

		PacketUtils.pushInternalError(response, "the shop could not be built", { cause: new Error("connection timeout on table players") });

		expect(response).toHaveLength(1);
		expect(response[0]).toBeInstanceOf(ErrorInternalPacket);
		expect((response[0] as ErrorInternalPacket).reason).toBe("the shop could not be built");
		expect(JSON.stringify(response[0])).not.toContain("connection timeout");
	});

	it("never sends the identifiers of the failing player to the client", () => {
		vi.spyOn(CrowniclesLogger, "error")
			.mockImplementation(() => {});
		const response: CrowniclesPacket[] = [];

		PacketUtils.pushInternalError(response, "no small event can be executed", {
			context: {
				keycloakId: "8f14e45f-ceea-467a-9575-28db1c0a4a24", petId: 12
			}
		});

		expect(JSON.stringify(response[0])).not.toContain("8f14e45f");
		expect(JSON.stringify(response[0])).not.toContain("12");
	});

	it("logs the reason server-side", () => {
		const errorSpy = vi.spyOn(CrowniclesLogger, "error")
			.mockImplementation(() => {});

		PacketUtils.pushInternalError([], "small event xyz is missing");

		expect(errorSpy).toHaveBeenCalledWith("small event xyz is missing", undefined);
	});

	it("logs the identifiers server-side", () => {
		const errorSpy = vi.spyOn(CrowniclesLogger, "error")
			.mockImplementation(() => {});

		PacketUtils.pushInternalError([], "no big event available", { context: { keycloakId: "player-42" } });

		expect(errorSpy).toHaveBeenCalledWith("no big event available", { keycloakId: "player-42" });
	});

	it("logs the caught exception alongside the reason when there is one", () => {
		const errorWithObjSpy = vi.spyOn(CrowniclesLogger, "errorWithObj")
			.mockImplementation(() => {});
		const cause = new Error("SQLState 08S01");

		PacketUtils.pushInternalError([], "packet processing failed", { cause });

		expect(errorWithObjSpy).toHaveBeenCalledWith("packet processing failed", { cause });
	});
});
