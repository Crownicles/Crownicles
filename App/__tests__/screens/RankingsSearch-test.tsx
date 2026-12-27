import {
	act, fireEvent, render, screen
} from "@testing-library/react-native";
import { PlayerSearchReq } from "ws-packets/src/fromClient/PlayerSearchReq";
import { PlayerSearchRes } from "ws-packets/src/fromServer/common/PlayerSearchRes";
import { FoundPlayer } from "ws-packets/src/objects/PlayerSearch";
import { Rankings } from "@/src/components/Rankings";
import { GameClient } from "@/src/networking/GameClient";
import { TYPING_PAUSE_MS } from "@/src/store/usePlayerSearch";
import { fakeGameRules } from "@/src/testing/fakeGameRules";
import { loadGameRules } from "@/src/rules/GameRules";

const mockNavigate = jest.fn();
const mockOpenPlayer = jest.fn();
jest.mock("expo-router", () => ({
	useFocusEffect: jest.fn(), useRouter: (): object => ({ navigate: mockNavigate })
}));
jest.mock("@/src/navigation/OtherProfiles", () => ({
	useOpenPlayer: () => mockOpenPlayer, useOpenGuild: () => jest.fn()
}));
jest.mock("@/src/networking/GameClient", () => ({ GameClient: { request: jest.fn() } }));
jest.mock("@/src/components/GameQueryContent", () => ({ GameQueryContent: (): null => null }));
jest.mock("@/src/store/useRankings", () => ({ useRankings: (): object => ({ status: "loading" }) }));
jest.mock("@/src/AppIcons", () => ({ AppIcons: {
	getIcon: (): string => "", getIconOrNull: (): null => null
} }));
jest.mock("@/src/translations/i18n", () => ({ i18n: {
	language: "en", t: (key: string): string => key
} }));

const FIELD = "app:playerSearch.find";
const BOARD = "app:arena.rankings.types.Score";
const ALARIC: FoundPlayer = {
	playerRef: "ref-alaric", name: "Alaric", level: 42, classId: 4
};
const SELF: FoundPlayer = {
	playerRef: "ref-self", name: "Alarik", level: 40, classId: 4, self: true
};

async function lookFor(text: string): Promise<void> {
	await fireEvent.changeText(screen.getByLabelText(FIELD), text);
	await act(async () => {
		await jest.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
	});
}

describe("looking for a player from the rankings", () => {
	beforeEach(() => {
		jest.useFakeTimers();
		jest.clearAllMocks();
		loadGameRules(fakeGameRules);
		jest.mocked(GameClient.request).mockResolvedValue({
			kind: "answer",
			packet: Object.assign(new PlayerSearchRes(), { outcome: {
				type: "found", players: [ALARIC, SELF]
			} })
		});
	});
	afterEach(() => jest.useRealTimers());

	it("gives the place of the boards to whoever is found, and gives it back with the field emptied", async () => {
		await render(<Rankings />);
		await lookFor("a");
		expect(screen.getByText(BOARD)).toBeTruthy();
		await lookFor("ala");
		expect(jest.mocked(GameClient.request).mock.calls[0][0]).toEqual(Object.assign(new PlayerSearchReq(), {
			search: "ala", purpose: "profile"
		}));
		expect(screen.queryByText(BOARD)).toBeNull();
		expect(screen.getByRole("button", { name: "Alaric" })).toBeTruthy();
		await lookFor("");
		expect(screen.getByText(BOARD)).toBeTruthy();
	});

	it("opens the profile of the player pressed, and one's own tab for oneself", async () => {
		await render(<Rankings />);
		await lookFor("ala");
		await fireEvent.press(screen.getByRole("button", { name: "Alaric" }));
		expect(mockOpenPlayer).toHaveBeenCalledWith("ref-alaric");
		await fireEvent.press(screen.getByRole("button", { name: "Alarik" }));
		expect(mockNavigate).toHaveBeenCalledWith("/profile");
		expect(mockOpenPlayer).toHaveBeenCalledTimes(1);
	});

	it("shows no field with a server that cannot look for a profile", async () => {
		loadGameRules({
			...fakeGameRules, playerSearch: { minLength: 2 }
		});
		await render(<Rankings />);
		expect(screen.queryByLabelText(FIELD)).toBeNull();
		expect(screen.getByText(BOARD)).toBeTruthy();
	});
});
