import {
	fireEvent, render, screen, waitFor
} from "@testing-library/react-native";
import {
	QueryClient, QueryClientProvider
} from "@tanstack/react-query";
import { ReactNode } from "react";
import {
	BossArchives, BossArchivesContent
} from "@/src/components/BossArchives";
import { GameClient } from "@/src/networking/GameClient";
import {
	BossLeaderboardRes, BossRecordsRes
} from "ws-packets/src/fromServer/fight/BossArchivesRes";

const mockOpenPlayer = jest.fn();
jest.mock("expo-router", () => ({
	useFocusEffect: jest.fn(), useRouter: (): object => ({ navigate: jest.fn() })
}));
jest.mock("@/src/navigation/OtherProfiles", () => ({
	useOpenPlayer: () => mockOpenPlayer, useOpenGuild: () => jest.fn()
}));
jest.mock("@/src/networking/GameClient", () => ({ GameClient: { request: jest.fn() } }));
jest.mock("@/src/AppIcons", () => ({ AppIcons: {
	getIcon: (): string => "", getIconOrNull: (): null => null
} }));
jest.mock("@/src/translations/i18n", () => ({ i18n: {
	language: "fr",
	t: (key: string, options?: Record<string, unknown>): string => options && Object.keys(options).some(name => name !== "defaultValue")
		? `${key} ${Object.values(options).join(" ")}`
		: key
} }));

const ARCHIVES: BossRecordsRes = Object.assign(new BossRecordsRes(), {
	leaderboardClassIds: [12, 13],
	personalRecords: [
		{
			monsterId: "kraken", monsterLevel: 42, classId: 12, turns: 8, date: 1_700_000_000_000, story: "swift",
			favouriteAction: {
				actionId: "quickAttack", count: 5
			}
		}
	]
});

function board(entries: BossLeaderboardRes["entries"]): unknown {
	return {
		kind: "answer",
		packet: Object.assign(new BossLeaderboardRes(), {
			monsterId: "magmaTitan", classId: 12, entries
		})
	};
}

function wrapper({ children }: { children: ReactNode }): ReactNode {
	return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: {
		retry: false, gcTime: Infinity
	} } })}>{children}</QueryClientProvider>;
}

describe("the castle archivist", () => {
	beforeEach(() => jest.clearAllMocks());

	it("lists every final boss, and tells how one was beaten", async () => {
		await render(<BossArchivesContent archives={ARCHIVES} />, { wrapper });
		expect(screen.getAllByText("app:archivist.noVictory")).toHaveLength(4);
		expect(screen.getByText("app:battle.level 42 · app:archivist.turns 8")).toBeTruthy();
		await fireEvent.press(screen.getByRole("button", { name: "models:monsters.kraken.name" }));
		expect(screen.getByText("commands:report.city.bossArchivist.personal.story swift")).toBeTruthy();
		expect(screen.getByText(/app:archivist.actionUses .*quickAttack.* 5/)).toBeTruthy();
	});

	it("invites to a first victory over a boss never beaten", async () => {
		await render(<BossArchivesContent archives={ARCHIVES} />, { wrapper });
		await fireEvent.press(screen.getByRole("button", { name: "models:monsters.leviathan.name" }));
		expect(screen.getByText("commands:report.city.bossArchivist.personal.noRecord models:monsters.leviathan.name")).toBeTruthy();
	});

	it("reads the champions of the chosen boss and class, whose profile opens", async () => {
		jest.mocked(GameClient.request).mockResolvedValue(board([
			{
				name: "Ada", playerRef: "opaque", sameContext: false, monsterLevel: 60, turns: 14
			}
		]) as never);
		await render(<BossArchivesContent archives={ARCHIVES} />, { wrapper });
		await fireEvent.press(screen.getByText("app:archivist.views.leaderboards"));
		await waitFor(() => expect(screen.getByText("Ada")).toBeTruthy());
		expect(jest.mocked(GameClient.request).mock.calls[0][0]).toMatchObject({
			monsterId: "magmaTitan", classId: 12
		});
		await fireEvent.press(screen.getByRole("button", { name: /openProfile/ }));
		expect(mockOpenPlayer).toHaveBeenCalledWith("opaque");
		await fireEvent.press(screen.getByRole("tab", { name: "models:monsters.kraken.name" }));
		await fireEvent.press(screen.getByRole("tab", { name: "models:classes.13" }));
		await waitFor(() => expect(jest.mocked(GameClient.request).mock.calls.at(-1)![0]).toMatchObject({
			monsterId: "kraken", classId: 13
		}));
	});

	it("says a leaderboard is empty, and that they are closed away from the archivist", async () => {
		jest.mocked(GameClient.request).mockResolvedValue(board([]) as never);
		const view = await render(<BossArchivesContent archives={ARCHIVES} />, { wrapper });
		await fireEvent.press(screen.getByText("app:archivist.views.leaderboards"));
		await waitFor(() => expect(screen.getByText("commands:report.city.bossArchivist.leaderboard.empty")).toBeTruthy());
		await view.unmount();
		await render(<BossArchivesContent archives={Object.assign(new BossRecordsRes(), {
			personalRecords: [], leaderboardClassIds: []
		})} />, { wrapper });
		await fireEvent.press(screen.getByText("app:archivist.views.leaderboards"));
		expect(screen.getByText("app:archivist.closed")).toBeTruthy();
	});

	it("asks the server for the records", async () => {
		jest.mocked(GameClient.request).mockResolvedValue({
			kind: "answer", packet: ARCHIVES
		} as never);
		await render(<BossArchives />, { wrapper });
		await waitFor(() => expect(screen.getByText("app:archivist.views.personal")).toBeTruthy());
	});
});
