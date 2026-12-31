import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";

const config = vi.hoisted(() => ({ TEST_MODE: true }));
vi.mock("../../../src/bootstrap", () => ({ botConfig: config }));
vi.mock("../../../src/core/utils/CommandUtils", () => ({
	commandRequires: () => (): void => undefined,
	CommandUtils: { WHERE: {} }
}));
vi.mock("../../../src/core/testCommands/TestCommandsAssistant", async importOriginal => ({
	...await importOriginal<typeof import("../../../src/core/testCommands/TestCommandsAssistant")>(),
	suggestTestCommands: vi.fn()
}));
vi.mock("../../../src/core/testCommands/TestCommandRunner", () => ({ executeTestCommands: vi.fn() }));

import TestAiCommand from "../../../src/commands/admin/TestAiCommand";
import {
	suggestTestCommands, TestCommandsAssistantError, TestCommandsSuggestion
} from "../../../src/core/testCommands/TestCommandsAssistant";
import { executeTestCommands } from "../../../src/core/testCommands/TestCommandRunner";
import {
	Player, Players
} from "../../../src/core/database/game/models/Player";
import { ReactionCollectorController } from "../../../src/core/utils/ReactionsCollector";
import {
	ReactionCollectorCreationPacket, ReactionCollectorReactPacket
} from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import {
	CommandTestAiAcceptPacketRes, CommandTestAiErrorPacketRes, CommandTestAiRefusePacketRes
} from "../../../../Lib/src/packets/commands/CommandTestAiPacket";
import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { TestAiConstants } from "../../../../Lib/src/constants/TestAiConstants";

const PLAYER = {
	keycloakId: "tester", level: 3, startTravelDate: new Date(0)
} as Player;
const FRESH_PLAYER = { keycloakId: "tester", level: 4 } as Player;
const CONTEXT = { keycloakId: "tester" } as PacketContext;
const SUGGESTION: TestCommandsSuggestion = {
	commands: ["playerlevel 50", "stopcurrenttravel"], explanation: "Voilà", affectsEveryone: false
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
		vi.mocked(executeTestCommands).mockReset();
		vi.spyOn(Players, "getByKeycloakId").mockResolvedValue(FRESH_PLAYER);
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
		expect(executeTestCommands).toHaveBeenCalledExactlyOnceWith(SUGGESTION.commands, FRESH_PLAYER, expect.anything(), CONTEXT);
		expect(response).toContainEqual(expect.any(CommandTestAiAcceptPacketRes));
	});

	it("runs nothing when refused", async () => {
		const [creation] = await ask();
		const response = await react(creation, "tester", 1);

		expect(response).toContainEqual(expect.any(CommandTestAiRefusePacketRes));
		expect(executeTestCommands).not.toHaveBeenCalled();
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
