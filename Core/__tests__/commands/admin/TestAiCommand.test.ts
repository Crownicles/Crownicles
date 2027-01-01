import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";

const config = vi.hoisted(() => ({ TEST_MODE: true }));
vi.mock("../../../src/bootstrap", () => ({ botConfig: config }));
vi.mock("../../../src/core/utils/CommandUtils", () => ({
	commandRequires: () => (): void => undefined,
	CommandUtils: { WHERE: {} }
}));
vi.mock("../../../src/core/testCommands/ai/TestCommandsAssistant", async importOriginal => ({
	...await importOriginal<typeof import("../../../src/core/testCommands/ai/TestCommandsAssistant")>(),
	suggestTestCommands: vi.fn()
}));
vi.mock("../../../src/core/testCommands/TestCommandRunner", () => ({ executeTestCommands: vi.fn() }));
vi.mock("../../../src/core/utils/PacketUtils", () => ({ PacketUtils: { sendPackets: vi.fn() } }));

import TestAiCommand from "../../../src/commands/admin/TestAiCommand";
import {
	suggestTestCommands, TestCommandsAssistantError, TestCommandsSuggestion
} from "../../../src/core/testCommands/ai/TestCommandsAssistant";
import { executeTestCommands } from "../../../src/core/testCommands/TestCommandRunner";
import {
	Home, Homes
} from "../../../src/core/database/game/models/Home";
import { PacketUtils } from "../../../src/core/utils/PacketUtils";
import {
	Player, Players
} from "../../../src/core/database/game/models/Player";
import { ReactionCollectorController } from "../../../src/core/utils/ReactionsCollector";
import {
	ReactionCollectorCreationPacket, ReactionCollectorReactPacket
} from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import {
	CommandTestAiAcceptPacketRes, CommandTestAiErrorPacketRes, CommandTestAiOpusPacketRes, CommandTestAiRefusePacketRes
} from "../../../../Lib/src/packets/commands/CommandTestAiPacket";
import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { TestAiConstants } from "../../../../Lib/src/constants/TestAiConstants";

const PLAYER = {
	keycloakId: "tester", level: 3, startTravelDate: new Date(0), isDead: () => false
} as Player;
const FRESH_PLAYER = {
	keycloakId: "tester", level: 4, startTravelDate: new Date(0), petId: 5, isDead: () => false
} as Player;
const SUCCESS = {
	command: "playerlevel 50", message: "Niveau 50"
};
const FAILURE = {
	command: "giveitem 0 1", message: "stack", error: new Error("Aucun emplacement libre")
};
const CONTEXT = { keycloakId: "tester" } as PacketContext;
const SUGGESTION: TestCommandsSuggestion = {
	commands: ["playerlevel 50", "stopcurrenttravel"], explanation: "Voilà", affectsEveryone: false, cost: 0.01, remainingBudget: 4.5
};

async function ask(): Promise<CrowniclesPacket[]> {
	const response: CrowniclesPacket[] = [];
	await new TestAiCommand().execute(response, PLAYER, { request: "lvl 50" }, CONTEXT);
	return response;
}

async function react(creation: CrowniclesPacket, keycloakId: string, reactionIndex: number): Promise<CrowniclesPacket[]> {
	const response: CrowniclesPacket[] = [];
	await ReactionCollectorController.reactPacket(response, makePacket(ReactionCollectorReactPacket, {
		id: (creation as ReactionCollectorCreationPacket).id, keycloakId, reactionIndex
	}));
	return response;
}

describe("/ai in Core", () => {
	beforeEach(() => {
		config.TEST_MODE = true;
		vi.useFakeTimers();
		vi.mocked(suggestTestCommands).mockReset()
			.mockResolvedValue(SUGGESTION);
		vi.mocked(executeTestCommands).mockReset()
			.mockResolvedValue([SUCCESS]);
		vi.mocked(PacketUtils.sendPackets).mockReset();
		vi.spyOn(Players, "getByKeycloakId").mockResolvedValue(FRESH_PLAYER);
		vi.spyOn(Homes, "getOfPlayer").mockResolvedValue({ level: 2 } as Home);
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it("runs the commands on the up-to-date player, only once accepted by them", async () => {
		const [creation] = await ask();
		expect(executeTestCommands).not.toHaveBeenCalled();

		await react(creation, "someone else", 0);
		expect(executeTestCommands).not.toHaveBeenCalled();

		const response = await react(creation, "tester", 0);
		expect(executeTestCommands).toHaveBeenCalledExactlyOnceWith(SUGGESTION.commands, {
			player: FRESH_PLAYER, response: expect.anything(), context: CONTEXT
		});
		expect(response.find(packet => packet instanceof CommandTestAiAcceptPacketRes)).toMatchObject({
			results: [{
				command: "playerlevel 50", message: "Niveau 50", isError: false
			}]
		});
	});

	it("runs nothing when refused", async () => {
		const [creation] = await ask();
		const response = await react(creation, "tester", 1);

		expect(response).toContainEqual(expect.any(CommandTestAiRefusePacketRes));
		expect(executeTestCommands).not.toHaveBeenCalled();
	});

	/**
	 * Packets sent on their own after the results, once the pending suggestion of a fix is over
	 */
	async function sentAfterResults(): Promise<CrowniclesPacket[]> {
		await vi.advanceTimersByTimeAsync(0);
		return vi.mocked(PacketUtils.sendPackets).mock.calls.at(-1)?.[1] ?? [];
	}

	it("suggests nothing more when every command succeeded", async () => {
		const [creation] = await ask();
		await react(creation, "tester", 0);

		expect(await sentAfterResults()).toEqual([]);
		expect(suggestTestCommands).toHaveBeenCalledOnce();
	});

	it("suggests a fix to confirm after a failure, a limited number of times", async () => {
		vi.mocked(executeTestCommands).mockResolvedValue([SUCCESS, FAILURE]);
		let [creation] = await ask();

		for (let fix = 1; fix <= TestAiConstants.MAX_FIXES; fix++) {
			await react(creation, "tester", 0);
			[creation] = await sentAfterResults();
			expect(creation).toMatchObject({
				mainPacket: false, data: { data: { origin: TestAiConstants.ORIGINS.FIX } }
			});
			expect(executeTestCommands).toHaveBeenCalledTimes(fix);
			expect(vi.mocked(suggestTestCommands).mock.lastCall?.[0]).toMatchObject({
				text: "lvl 50", player: {
					level: 4, hasPet: true, homeLevel: 2
				}
			});
			expect(vi.mocked(suggestTestCommands).mock.lastCall?.[0].outcomes).toHaveLength(2 * fix);
		}

		await react(creation, "tester", 0);
		await sentAfterResults();
		expect(suggestTestCommands).toHaveBeenCalledTimes(1 + TestAiConstants.MAX_FIXES);
	});

	it("asks Opus for another suggestion without running the rejected one", async () => {
		const [creation] = await ask();
		const response = await react(creation, "tester", 2);

		expect(response).toContainEqual(expect.any(CommandTestAiOpusPacketRes));
		const [opusCreation] = await sentAfterResults() as ReactionCollectorCreationPacket[];
		expect(executeTestCommands).not.toHaveBeenCalled();
		expect(vi.mocked(suggestTestCommands).mock.lastCall?.[0]).toMatchObject({
			text: "lvl 50", rejectedCommands: SUGGESTION.commands
		});
		expect(opusCreation).toMatchObject({
			mainPacket: false, data: { data: { origin: TestAiConstants.ORIGINS.OPUS } }
		});
		expect(opusCreation.reactions).toHaveLength(2);
	});

	it("goes back to Haiku to fix the commands suggested by Opus", async () => {
		const [creation] = await ask();
		await react(creation, "tester", 2);
		const [opusCreation] = await sentAfterResults();
		vi.mocked(executeTestCommands).mockResolvedValue([FAILURE]);
		await react(opusCreation, "tester", 0);
		await sentAfterResults();

		expect(vi.mocked(suggestTestCommands).mock.lastCall?.[0]).toMatchObject({
			outcomes: [FAILURE], rejectedCommands: []
		});
	});

	it("tells when no fix exists", async () => {
		vi.mocked(executeTestCommands).mockResolvedValue([FAILURE]);
		const [creation] = await ask();
		vi.mocked(suggestTestCommands).mockRejectedValueOnce(new TestCommandsAssistantError(TestAiConstants.ERRORS.NO_COMMAND, "Impossible"));
		await react(creation, "tester", 0);

		expect(await sentAfterResults()).toMatchObject([{
			error: TestAiConstants.ERRORS.NO_FIX, details: "Impossible", origin: TestAiConstants.ORIGINS.FIX
		}]);
	});

	it("does nothing outside of the test mode", async () => {
		config.TEST_MODE = false;

		expect(await ask()).toEqual([]);
		expect(suggestTestCommands).not.toHaveBeenCalled();
	});

	it("pays one request at a time per player, and accepts a new one after a failure", async () => {
		let fail: (error: Error) => void = () => undefined;
		vi.mocked(suggestTestCommands).mockReturnValueOnce(new Promise((_resolve, reject) => {
			fail = reject;
		}));
		const first = ask();

		expect(await ask()).toMatchObject([{ error: TestAiConstants.ERRORS.ALREADY_RUNNING }]);
		expect(suggestTestCommands).toHaveBeenCalledOnce();

		fail(new TestCommandsAssistantError(TestAiConstants.ERRORS.NO_COMMAND, "Impossible"));
		const [error] = await first;
		expect(error).toBeInstanceOf(CommandTestAiErrorPacketRes);
		expect(error).toMatchObject({
			error: TestAiConstants.ERRORS.NO_COMMAND, details: "Impossible"
		});
		expect((await ask())[0]).toBeInstanceOf(ReactionCollectorCreationPacket);
	});
});
