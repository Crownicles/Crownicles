import {
	act, fireEvent, render, screen, waitFor
} from "@testing-library/react-native";
import { PlayerSearchReq } from "ws-packets/src/fromClient/PlayerSearchReq";
import { PlayerSearchRes } from "ws-packets/src/fromServer/common/PlayerSearchRes";
import {
	FoundPlayer, PLAYER_SEARCH_OBSTACLES, PLAYER_SEARCH_PURPOSES, PlayerSearchOutcome
} from "ws-packets/src/objects/PlayerSearch";
import {
	UnlockPlayerReq, UnlockReq
} from "ws-packets/src/fromClient/PlayerUtilityReq";
import { PlayerSearch } from "@/src/components/PlayerSearch";
import { PrisonerRelease } from "@/src/components/Utilities";
import {
	GameAnswer, GameClient
} from "@/src/networking/GameClient";
import { TYPING_PAUSE_MS } from "@/src/store/usePlayerSearch";
import { fakeGameRules } from "@/src/testing/fakeGameRules";
import { loadGameRules } from "@/src/rules/GameRules";

jest.mock("@/src/networking/GameClient", () => ({ GameClient: { request: jest.fn() } }));
jest.mock("@/src/collectors/CollectorsContext", () => ({ useCollectors: () => ({ track: jest.fn() }) }));
jest.mock("@/src/AppIcons", () => ({ AppIcons: {
	getIcon: (): string => "", getIconOrNull: (): null => null
} }));
jest.mock("@/src/translations/i18n", () => ({ i18n: { t: (key: string, options?: { player?: string }): string => options?.player ? `${key} ${options.player}` : key } }));

const LABEL = "app:playerSearch.label";
const ALARIC: FoundPlayer = {
	playerRef: "ref-alaric", name: "Alaric", level: 42, classId: 4
};
const ALARIK: FoundPlayer = {
	playerRef: "ref-alarik", name: "Alarik", level: 30, classId: 4, obstacle: PLAYER_SEARCH_OBSTACLES.ALREADY_IN_GUILD
};

function answer(outcome: PlayerSearchOutcome): GameAnswer<PlayerSearchRes> {
	return {
		kind: "answer", packet: Object.assign(new PlayerSearchRes(), { outcome })
	};
}

function found(...players: FoundPlayer[]): GameAnswer<PlayerSearchRes> {
	return answer({
		type: "found", players
	});
}

async function type(text: string): Promise<void> {
	await fireEvent.changeText(screen.getByLabelText(LABEL), text);
}

async function pause(): Promise<void> {
	await act(async () => {
		await jest.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
	});
}

function buttonOf(player: FoundPlayer): ReturnType<typeof screen.getByRole> {
	return screen.getByRole("button", { name: `app:playerSearch.actionOn ${player.name}` });
}

describe("finding a player by name", () => {
	const onChoose = jest.fn();
	async function open(): Promise<void> {
		await render(<PlayerSearch purpose={PLAYER_SEARCH_PURPOSES.GUILD_INVITE} minLength={2} action="invite" onChoose={onChoose} />);
	}
	beforeEach(() => {
		jest.useFakeTimers();
		jest.clearAllMocks();
		jest.mocked(GameClient.request).mockResolvedValue(found(ALARIC, ALARIK));
	});
	afterEach(() => jest.useRealTimers());

	it("waits for enough letters, then for a pause in the typing", async () => {
		await open();
		expect(screen.getByText("app:playerSearch.hint")).toBeTruthy();
		await type("A ");
		await pause();
		expect(GameClient.request).not.toHaveBeenCalled();
		await type("Al");
		await type("Alar");
		expect(screen.getByText("app:playerSearch.searching")).toBeTruthy();
		await pause();
		expect(GameClient.request).toHaveBeenCalledTimes(1);
		expect(jest.mocked(GameClient.request).mock.calls[0][0]).toEqual(Object.assign(new PlayerSearchReq(), {
			search: "Alar", purpose: "guildInvite"
		}));
	});

	it("chooses a player from their row, unless something prevents it", async () => {
		await open();
		await type("Alar");
		await pause();
		expect(screen.getByText("app:playerSearch.obstacles.alreadyInGuild")).toBeTruthy();
		await fireEvent.press(buttonOf(ALARIK));
		expect(onChoose).not.toHaveBeenCalled();
		await fireEvent.press(buttonOf(ALARIC));
		expect(onChoose).toHaveBeenCalledWith(ALARIC);
	});

	it("ignores the answer to a text changed since", async () => {
		let answerFirst: (value: GameAnswer<PlayerSearchRes>) => void = () => undefined;
		jest.mocked(GameClient.request).mockReturnValueOnce(new Promise(resolve => {
			answerFirst = resolve as typeof answerFirst;
		}));
		await open();
		await type("Alar");
		await pause();
		jest.mocked(GameClient.request).mockResolvedValueOnce(found());
		await type("Zoe");
		await pause();
		expect(screen.getByText("app:playerSearch.noMatch")).toBeTruthy();
		await act(async () => answerFirst(found(ALARIC)));
		expect(screen.queryByText("Alaric")).toBeNull();
	});

	it.each([
		{
			name: "a lost connection", reply: { kind: "timeout" } as GameAnswer<PlayerSearchRes>, message: "app:common.connectionError"
		},
		{
			name: "too many searches", reply: answer({ type: "tooMany" }), message: "app:playerSearch.tooMany"
		},
		{
			name: "names that cannot be read", reply: answer({ type: "unavailable" }), message: "app:playerSearch.unavailable"
		}
	])("tells $name and searches again on demand", async ({
		reply, message
	}) => {
		jest.mocked(GameClient.request).mockResolvedValueOnce(reply);
		await open();
		await type("Alar");
		await pause();
		expect(screen.getByText(message)).toBeTruthy();
		await fireEvent.press(screen.getByText("app:common.retry"));
		await act(async () => {
			await jest.advanceTimersByTimeAsync(0);
		});
		expect(screen.getByText("Alaric")).toBeTruthy();
	});
});

describe("freeing a player", () => {
	beforeEach(() => {
		jest.clearAllMocks();
		jest.mocked(GameClient.request).mockImplementation(packet => Promise.resolve(packet instanceof PlayerSearchReq
			? found(ALARIC)
			: {
				kind: "alternative", packetName: "PlayerUtilityRes", packet: {}
			}) as never);
	});
	afterEach(() => loadGameRules(fakeGameRules));

	it("goes through their handle once found", async () => {
		await render(<PrisonerRelease />);
		await type("Alaric");
		await waitFor(() => expect(screen.getByText("Alaric")).toBeTruthy());
		await fireEvent.press(buttonOf(ALARIC));
		await waitFor(() => expect(GameClient.request).toHaveBeenCalledTimes(2));
		expect(jest.mocked(GameClient.request).mock.calls[1][0]).toEqual(Object.assign(new UnlockPlayerReq(), { playerRef: "ref-alaric" }));
	});

	it("still goes through their rank on a server that cannot find them by name", async () => {
		const {
			playerSearch: _, ...olderServer
		} = fakeGameRules;
		loadGameRules(olderServer);
		await render(<PrisonerRelease />);
		await fireEvent.changeText(screen.getByLabelText("app:utilities.prisonerRank"), "12");
		await fireEvent.press(screen.getByText("app:utilities.unlock"));
		await waitFor(() => expect(GameClient.request).toHaveBeenCalled());
		expect(jest.mocked(GameClient.request).mock.calls[0][0]).toEqual(Object.assign(new UnlockReq(), { rank: 12 }));
	});
});
