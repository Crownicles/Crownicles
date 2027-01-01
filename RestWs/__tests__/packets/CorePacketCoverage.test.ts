import {readdirSync, readFileSync} from "fs";
import {join} from "path";
import {describe, expect, it} from "vitest";

const ROOT = join(__dirname, "../../..");

/** Packets the app is never meant to receive, and why. */
const NOT_FOR_THE_APP: Record<string, string> = {
	CommandExportGDPRRes: "administration, on Discord only",
	CommandGetPlayerInfoRes: "administration, on Discord only",
	CommandGetResourcesRes: "administration, on Discord only",
	CommandMaintenancePacketRes: "administration, on Discord only",
	CommandSetPlayerInfoDoesntExistError: "administration, on Discord only",
	CommandSetPlayerInfoRes: "administration, on Discord only",
	RequirementRightPacket: "administration, on Discord only",
	CommandReportRoyalBlacksmithMockBadgeAlreadyOwnedRes: "a wink on top of the upgrade result, which the app already shows",
	CommandReportRoyalBlacksmithMockBadgeGivenRes: "the app celebrates every new badge on its own",
	ItemAcceptPacket: "the app shows the item found, then the bag it went in",
	ReactionCollectorResetTimerPacketRes: "only Discord resets the timer of a collector",
	CommandShopClosed: "the app closes the shop itself"
};

function sources(directory: string): string {
	return readdirSync(join(ROOT, directory), {recursive: true})
		.map(String)
		.filter(file => file.endsWith(".ts"))
		.map(file => readFileSync(join(ROOT, directory, file), "utf8"))
		.join("\n");
}

function packetsSentByCore(): string[] {
	const declared = [...sources("Lib/src/packets").matchAll(/@sendablePacket\(PacketDirection\.(\w+)\)\s*export (?:abstract )?class (\w+)/gu)]
		.filter(([, direction]) => direction !== "FRONT_TO_BACK")
		.map(([, , name]) => name);
	const made = new Set([...sources("Core/src").matchAll(/makePacket\(\s*(\w+)/gu)].map(([, name]) => name));
	return declared.filter(name => made.has(name));
}

describe("packets Core answers the app with", () => {
	const gateway = new Set(sources("RestWs/src").match(/\w+/gu));

	it("all reach it, apart from the ones it has no use for", () => {
		// Small events without a translator of their own reach the app as one generic result
		const lost = packetsSentByCore().filter(name => !name.startsWith("SmallEvent") && !gateway.has(name) && !(name in NOT_FOR_THE_APP));
		expect(lost).toEqual([]);
	});

	it("keep no exception for a packet that is now translated", () => {
		expect(Object.keys(NOT_FOR_THE_APP).filter(name => gateway.has(name))).toEqual([]);
	});
});
