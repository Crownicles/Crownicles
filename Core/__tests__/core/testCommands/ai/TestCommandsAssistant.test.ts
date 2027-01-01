import {
	afterEach, beforeEach, describe, expect, it, MockInstance, vi
} from "vitest";

const config = vi.hoisted(() => ({
	ANTHROPIC_API_KEY: "SECRET", AI_MONTHLY_BUDGET: 5
}));
vi.mock("../../../../src/bootstrap", () => ({ botConfig: config }));
vi.mock("../../../../src/core/testCommands/ai/IssueReader", async importOriginal => ({
	...await importOriginal<typeof import("../../../../src/core/testCommands/ai/IssueReader")>(),
	readIssue: vi.fn()
}));

import {
	CommandsTest, TypeKey
} from "../../../../src/core/CommandsTest";
import { suggestTestCommands } from "../../../../src/core/testCommands/ai/TestCommandsAssistant";
import { TestAiCalls } from "../../../../src/core/testCommands/ai/TestAiCall";
import { readIssue } from "../../../../src/core/testCommands/ai/IssueReader";
import { TestAiConstants } from "../../../../../Lib/src/constants/TestAiConstants";
import { CrowniclesLogger } from "../../../../../Lib/src/logs/CrowniclesLogger";

const PLAYER = {
	player: {
		level: 3, isTravelling: true, isInCity: false, isDead: false, hasPet: true, hasGuild: false, homeLevel: null
	},
	keycloakId: "tester",
	outcomes: [],
	rejectedCommands: []
};

function apiAnswer(commands: string[], explanation = "Voilà", stopReason = "end_turn"): Response {
	return new Response(JSON.stringify({
		stop_reason: stopReason,
		usage: {
			input_tokens: 100, cache_creation_input_tokens: null, cache_read_input_tokens: 50_000, output_tokens: 1000
		},
		content: [
			{
				type: "thinking", thinking: ""
			},
			{
				type: "text", text: JSON.stringify({
					commands, explanation
				})
			}
		]
	}));
}

describe("suggestTestCommands", () => {
	const fetchMock = vi.fn<typeof fetch>();
	let spent: number;
	let record: MockInstance<typeof TestAiCalls.record>;

	beforeEach(() => {
		config.ANTHROPIC_API_KEY = "SECRET";
		fetchMock.mockReset();
		vi.stubGlobal("fetch", fetchMock);
		spent = 0;
		record = vi.spyOn(TestAiCalls, "record").mockImplementation(call => {
			spent += call.costMicroDollars;
			return Promise.resolve();
		});
		vi.spyOn(TestAiCalls, "getCostSince").mockImplementation(() => Promise.resolve(spent));
		vi.spyOn(CrowniclesLogger, "errorWithObj").mockImplementation(() => undefined);
		vi.spyOn(CrowniclesLogger, "warn").mockImplementation(() => undefined);
		CommandsTest.testCommandsArray = {
			playerlevel: {
				name: "playerlevel", description: "", typeWaited: { niveau: TypeKey.INTEGER }, category: "Player"
			},
			stopcurrenttravel: {
				name: "stopcurrenttravel", description: "", category: "Map"
			},
			witch: {
				name: "witch", description: "Liste des actions : crapaud", category: "Map"
			},
			dailytimeout: {
				name: "dailytimeout", description: "", category: "Global action"
			}
		};
	});

	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});

	it("suggests the commands in order, from the request, the state of the player and the documentation of the skill", async () => {
		fetchMock.mockResolvedValue(apiAnswer([" playerlevel 50", "stopcurrenttravel"]));

		await expect(suggestTestCommands({ text: "lvl 50 skip trajet", ...PLAYER })).resolves.toEqual({
			commands: ["playerlevel 50", "stopcurrenttravel"], explanation: "Voilà", affectsEveryone: false, cost: 0.00101, remainingBudget: 4.99899
		});

		const [, options] = fetchMock.mock.calls[0];
		const body = JSON.parse(options?.body as string);
		expect(body.model).toBe("claude-haiku-5-5");
		expect(body.messages[0].content[0].text).toContain("niveau 3, en voyage, vivant, a un familier, sans guilde, sans maison");
		expect(body.messages[0].content[0].text).toContain("lvl 50 skip trajet");
		expect(body.system[1].text).toContain("/test stopcurrenttravel");
		expect(body.system[1].text).toContain("## Armes (/test giveitem 0 <id>)");
		expect(body.system[1].text).toContain("- witch : Liste des actions : crapaud");
		expect(options?.body).not.toContain("SECRET");
	});

	it.each([
		"/test commande:playerlevel 50 && stopcurrenttravel",
		"/test command:playerlevel 50 && /test stopcurrenttravel",
		"test playerlevel 50 && stopcurrenttravel &&"
	])("reads commands written as in Discord: %s", async command => {
		fetchMock.mockResolvedValue(apiAnswer([command]));

		await expect(suggestTestCommands({ text: "x", ...PLAYER })).resolves.toMatchObject({ commands: ["playerlevel 50", "stopcurrenttravel"] });
	});

	it("tells what succeeded and what failed when a fix is asked", async () => {
		fetchMock.mockResolvedValue(apiAnswer(["stopcurrenttravel"]));

		await suggestTestCommands({
			text: "stuff", ...PLAYER, outcomes: [{
				command: "playerlevel 50", message: ""
			}, {
				command: "giveitem 0 1", message: "", error: new Error("Aucun emplacement libre")
			}]
		});

		const [{ text: content }] = JSON.parse(fetchMock.mock.calls[0][1]?.body as string).messages[0].content;
		expect(content).toContain("Demande : stuff");
		expect(content).toContain("- playerlevel 50 : réussie\n- giveitem 0 1 : échec, Aucun emplacement libre");
	});

	it("asks Opus with a high effort for better commands than the rejected ones", async () => {
		fetchMock.mockResolvedValue(apiAnswer(["playerlevel 50"]));

		await suggestTestCommands({
			text: "stuff", ...PLAYER, rejectedCommands: ["playerlevel 5"]
		});

		const body = JSON.parse(fetchMock.mock.calls[0][1]?.body as string);
		expect(body.model).toBe("claude-opus-5-6");
		expect(body.output_config.effort).toBe("high");
		expect(body.messages[0].content[0].text).toContain("Demande : stuff");
		expect(body.messages[0].content[0].text).toContain("- playerlevel 5\n");
	});

	it("sends invalid commands back to Claude once", async () => {
		fetchMock.mockResolvedValueOnce(apiAnswer(["player playerlevel 50"]))
			.mockResolvedValueOnce(apiAnswer(["playerlevel 50"]));

		await expect(suggestTestCommands({
			text: "lvl 50", ...PLAYER
		})).resolves.toMatchObject({ commands: ["playerlevel 50"] });
		expect(fetchMock).toHaveBeenCalledTimes(2);
		expect(JSON.parse(fetchMock.mock.calls[1][1]?.body as string).messages[0].content[0].text).toContain("- player playerlevel 50\n");
	});

	it("tells that a player stopped in a city is not travelling anymore", async () => {
		fetchMock.mockResolvedValue(apiAnswer(["playerlevel 50"]));

		await suggestTestCommands({
			text: "x", ...PLAYER, player: {
				...PLAYER.player, isInCity: true
			}
		});

		const [{ text: content }] = JSON.parse(fetchMock.mock.calls[0][1]?.body as string).messages[0].content;
		expect(content).toContain("arrêté dans une ville");
		expect(content).not.toContain("en voyage");
	});

	it("joins the mentioned issue, its screenshots first", async () => {
		vi.mocked(readIssue).mockResolvedValue({
			number: 5320, title: "Boutons cassés", texts: ["Aller dans sa maison", "Pareil chez moi"], images: [{
				mediaType: "image/png", base64: "QUJD"
			}]
		});
		fetchMock.mockResolvedValue(apiAnswer(["playerlevel 50"]));

		await suggestTestCommands({
			...PLAYER, text: "met moi dans l'état pour reproduire 5320"
		});

		expect(readIssue).toHaveBeenCalledWith(5320);
		expect(JSON.parse(fetchMock.mock.calls[0][1]?.body as string).model).toBe("claude-sonnet-5-6");
		const [image, { text }] = JSON.parse(fetchMock.mock.calls[0][1]?.body as string).messages[0].content;
		expect(image).toEqual({
			type: "image", source: {
				type: "base64", media_type: "image/png", data: "QUJD"
			}
		});
		expect(text).toMatch(/<issue numero="5320">[^]*Boutons cassés[^]*Aller dans sa maison[^]*Commentaire :\nPareil chez moi[^]*<\/issue>/u);
	});

	it("tells when the issue cannot be read, without asking Claude", async () => {
		vi.mocked(readIssue).mockRejectedValue(new Error("404"));

		await expect(suggestTestCommands({
			...PLAYER, text: "issue 5675"
		})).rejects.toMatchObject({
			reason: TestAiConstants.ERRORS.UNREADABLE_ISSUE, details: "#5675"
		});
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("records every call, even the ones whose answer is unusable", async () => {
		fetchMock.mockResolvedValueOnce(apiAnswer(["additem 3"]))
			.mockResolvedValueOnce(apiAnswer([], "", "max_tokens"));

		await expect(suggestTestCommands({
			text: "x", ...PLAYER
		})).rejects.toMatchObject({ reason: TestAiConstants.ERRORS.API_FAILURE });
		expect(record).toHaveBeenCalledTimes(2);
		expect(record).toHaveBeenLastCalledWith({
			keycloakId: "tester", model: "claude-haiku-5-5", request: "x", costMicroDollars: 1010,
			inputTokens: 100, cacheWriteTokens: 0, cacheReadTokens: 50_000, outputTokens: 1000
		});
	});

	it("asks nothing once the budget of the month is spent", async () => {
		spent = 5_000_000;

		await expect(suggestTestCommands({
			text: "x", ...PLAYER
		})).rejects.toMatchObject({
			reason: TestAiConstants.ERRORS.BUDGET_SPENT, details: "5 $"
		});
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("flags the commands acting on every player", async () => {
		fetchMock.mockResolvedValue(apiAnswer(["playerlevel 50", "dailytimeout"]));

		await expect(suggestTestCommands({ text: "nouveau jour", ...PLAYER })).resolves.toMatchObject({ affectsEveryone: true });
	});

	it.each([
		["an unknown command", ["playerlevel 50", "additem 3"], "additem 3"],
		["a name inherited from Object", ["constructor"], "constructor"],
		["a wrong argument", ["playerlevel fort"], "playerlevel fort"],
		["a missing argument", ["playerlevel"], "playerlevel"]
	])("refuses the whole suggestion on %s, given twice", async (_case, commands, details) => {
		fetchMock.mockImplementation(() => Promise.resolve(apiAnswer(commands)));

		await expect(suggestTestCommands({ text: "x", ...PLAYER })).rejects.toMatchObject({
			reason: TestAiConstants.ERRORS.INVALID_COMMANDS, details
		});
	});

	it("refuses more commands than the confirmation can show", async () => {
		fetchMock.mockImplementation(() => Promise.resolve(apiAnswer(Array.from({ length: TestAiConstants.MAX_COMMANDS + 1 }, () => "stopcurrenttravel"))));

		await expect(suggestTestCommands({ text: "x", ...PLAYER })).rejects.toMatchObject({ reason: TestAiConstants.ERRORS.INVALID_COMMANDS });
	});

	it("tells why no command matches", async () => {
		fetchMock.mockResolvedValue(apiAnswer([], "Impossible"));

		await expect(suggestTestCommands({ text: "un café", ...PLAYER })).rejects.toMatchObject({
			reason: TestAiConstants.ERRORS.NO_COMMAND, details: "Impossible"
		});
	});

	it.each([
		["an HTTP error", (): Promise<Response> => Promise.resolve(new Response("{}", { status: 529 }))],
		["a network error", (): Promise<Response> => Promise.reject(new Error("unreachable"))],
		["a truncated answer", (): Promise<Response> => Promise.resolve(apiAnswer(["stopcurrenttravel"], "", "max_tokens"))],
		["a refusal", (): Promise<Response> => Promise.resolve(apiAnswer([], "", "refusal"))]
	])("reports an API failure on %s", async (_case, answer) => {
		fetchMock.mockImplementation(answer);

		await expect(suggestTestCommands({ text: "x", ...PLAYER })).rejects.toMatchObject({ reason: TestAiConstants.ERRORS.API_FAILURE });
	});

	it("calls nothing without a key", async () => {
		config.ANTHROPIC_API_KEY = "";

		await expect(suggestTestCommands({ text: "x", ...PLAYER })).rejects.toMatchObject({ reason: TestAiConstants.ERRORS.NOT_CONFIGURED });
		expect(fetchMock).not.toHaveBeenCalled();
	});
});
