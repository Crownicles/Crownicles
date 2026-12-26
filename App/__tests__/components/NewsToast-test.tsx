import {
	act, fireEvent, render, screen
} from "@testing-library/react-native";
import {
	AffectionNewsRes, DebtRepayableRes
} from "ws-packets/src/fromServer/character/AffectionRes";
import { ReportDestinationRes } from "ws-packets/src/fromServer/report/ReportDestinationRes";
import { QuestUpdatedRes } from "ws-packets/src/fromServer/missions/QuestUpdatedRes";
import { NewsToast } from "@/src/components/NewsToast";
import { ADVENTURE_QUESTS } from "@/src/navigation/AdventureTools";
import { newsStore } from "@/src/store/NewsStore";
import { useDeclareOutcomeShown } from "@/src/store/OutcomeShownStore";
import { WebSocketClient } from "@/src/networking/WebSocketClient";

const mockNavigate = jest.fn();
jest.mock("expo-router", () => ({ useRouter: (): object => ({ navigate: mockNavigate }) }));
jest.mock("@/src/translations/i18n", () => ({ i18n: {
	language: "en", t: (key: string): string => key
} }));
jest.mock("@/src/AppIcons", () => ({ AppIcons: {
	getIcon: (path: string): string => `icon:${path}`, getIconOrNull: (path: string): string => `icon:${path}`
} }));
jest.mock("@/src/components/UnlockCelebration", () => ({ useAdventureBusy: jest.fn(() => false) }));
jest.mock("@/src/journey/useJourney", () => ({ useJourney: (): object => ({ unannounced: null }) }));
jest.mock("@/src/store/MissionRewardsStore", () => ({ useMissionRewards: jest.fn(() => ({ unannounced: 0 })) }));

async function push(wireName: string, packet: object): Promise<void> {
	await act(async () => {
		Reflect.get(WebSocketClient.getInstance(), "pushedPacketRegistry").dispatch(wireName, packet);
	});
}

/** The result of an action, on screen or not. */
function Reading({ shown }: { shown: boolean }): null {
	useDeclareOutcomeShown(shown);
	return null;
}

describe("NewsToast", () => {
	afterEach(async () => {
		await act(async () => {
			newsStore.reset();
		});
		mockNavigate.mockClear();
	});

	it("tells the health an affection takes along the way", async () => {
		await render(<NewsToast />);
		await push(AffectionNewsRes.wireName, {
			self: true,
			news: {
				type: "healthLost", affectionId: "weakened", healthLost: 5
			}
		});
		expect(screen.getByText("models:alterations.names.weakened")).toBeTruthy();
		expect(screen.getByText("−5")).toBeTruthy();
	});

	it("tells what wet clothes gave the player who left them on", async () => {
		await render(<NewsToast />);
		await push(AffectionNewsRes.wireName, {
			self: true,
			news: {
				type: "ended", alterationId: "soaked", cause: "time", caughtAffectionId: "sick"
			}
		});
		expect(screen.getByText("models:alterations.ended.caught.sick")).toBeTruthy();
	});

	it("tells a player whose affection chose the road where it leads, and nothing of a road they chose", async () => {
		await render(<NewsToast />);
		await push(ReportDestinationRes.wireName, {});
		expect(newsStore.getSnapshot()).toBeNull();
		await push(ReportDestinationRes.wireName, { randomDestination: {
			affectionId: "confused", mapId: 4, mapTypeId: "fo"
		} });
		expect(screen.getByText("app:affection.news.lost")).toBeTruthy();
		expect(screen.getByText("app:affection.news.lostTowards")).toBeTruthy();
	});

	it("tells a player who let the question of the road run out where they leave for", async () => {
		await render(<NewsToast />);
		await push(ReportDestinationRes.wireName, { unansweredDestination: { mapId: 4 } });
		expect(screen.getByText("app:adventure.unanswered.title")).toBeTruthy();
		expect(screen.getByText("app:adventure.unanswered.towards")).toBeTruthy();
	});

	it("tells several pieces of news one after the other, and opens the quests from theirs", async () => {
		await render(<NewsToast />);
		await push(DebtRepayableRes.wireName, { self: true });
		await push(QuestUpdatedRes.wireName, {
			self: true,
			update: "progressed",
			quest: {
				kind: "steps", questId: "seeds", steps: ["commonHerb", "goldenClover"], stepsDone: 1, hintValues: {}
			}
		});
		expect(screen.getByText("commands:report.debt.nowRepayable")).toBeTruthy();
		expect(screen.queryByText("app:quests.toast.progressed")).toBeNull();
		await fireEvent.press(screen.getByText("commands:report.debt.title"));
		await fireEvent.press(screen.getByText("app:quests.toast.progressed"));
		expect(mockNavigate).toHaveBeenCalledWith(ADVENTURE_QUESTS);
		expect(newsStore.getSnapshot()).toBeNull();
	});

	it("leaves the end the player asked for to the screen that caused it", async () => {
		await render(<NewsToast />);
		await push(AffectionNewsRes.wireName, {
			self: true,
			news: {
				type: "ended", alterationId: "injured", cause: "doctor"
			}
		});
		expect(newsStore.getSnapshot()).toBeNull();
	});

	it("keeps the news of the other members of the guild out of the player's", async () => {
		await push(AffectionNewsRes.wireName, {
			self: false,
			news: {
				type: "healthLost", affectionId: "weakened", healthLost: 5
			}
		});
		await push(DebtRepayableRes.wireName, { self: false });
		expect(newsStore.getSnapshot()).toBeNull();
	});

	it("waits until the result of the action has been read", async () => {
		const view = await render(<><Reading shown /><NewsToast /></>);
		await push(AffectionNewsRes.wireName, {
			self: true,
			news: {
				type: "ended", alterationId: "injured", cause: "bed"
			}
		});
		expect(screen.queryByText("app:affection.news.ended")).toBeNull();
		await view.rerender(<><Reading shown={false} /><NewsToast /></>);
		expect(screen.getByText("app:affection.news.ended")).toBeTruthy();
	});

	it("only calls a cure partial when a cooked remedy left something of the affection", async () => {
		await render(<NewsToast />);
		await push(AffectionNewsRes.wireName, {
			self: true,
			news: {
				type: "ended", alterationId: "sleeping", cause: "natural", remainingAffectionId: "injured"
			}
		});
		expect(screen.queryByText("app:affection.partialCure")).toBeNull();
		await act(async () => newsStore.told(newsStore.getSnapshot()!.id));
		await push(AffectionNewsRes.wireName, {
			self: true,
			news: {
				type: "ended", alterationId: "feverish", cause: "cookedRemedy", remainingAffectionId: "sick"
			}
		});
		expect(screen.getByText("app:affection.partialCure")).toBeTruthy();
	});
});
