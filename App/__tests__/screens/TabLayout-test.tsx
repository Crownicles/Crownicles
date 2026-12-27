import type { ReactNode } from "react";
import {
	act, render, screen
} from "@testing-library/react-native";
import TabLayout from "@/app/(protected)/(tabs)/_layout";
import { ProfileRes } from "ws-packets/src/fromServer/profile/ProfileRes";
import { ReportBigEventResultRes } from "ws-packets/src/fromServer/report/ReportBigEventResultRes";
import { SmallEventResultRes } from "ws-packets/src/fromServer/smallEvents/SmallEventResultRes";
import { PLAYER_EFFECTS } from "ws-packets/src/objects/PlayerUtility";
import { reportEventStore } from "@/src/collectors/ReportEventStore";
import { ADVENTURE_HOME } from "@/src/navigation/AdventureTools";
import { ContestView } from "@/src/onboarding/Contest";
import { ONBOARDING_MOMENTS } from "@/src/onboarding/OnboardingStore";
import { useDeclareOutcomeShown } from "@/src/store/OutcomeShownStore";
import { usePlayerProfile } from "@/src/store/usePlayerProfile";
import { WebSocketClient } from "@/src/networking/WebSocketClient";
import { fakeAppState } from "@/src/testing/fakeAppState";

/** The effect of a character who is fine. */
const NO_EFFECT = "none";

/** Delivers a packet exactly as Core pushes it through the socket. */
function pushFromCore(wireName: string, packet: object): void {
	Reflect.get(WebSocketClient.getInstance(), "pushedPacketRegistry").dispatch(wireName, packet);
}

const mockRouter = {
	push: jest.fn(), navigate: jest.fn()
};
let mockPathname = "/";
jest.mock("expo-router", () => ({
	...jest.requireActual("expo-router"),
	useRouter: (): object => mockRouter,
	usePathname: (): string => mockPathname
}));

// The tabs themselves are covered by their own screens: here they only stand for "the adventure is still on screen".
jest.mock("expo-router/js-top-tabs", () => {
	const { Text } = jest.requireActual("react-native");
	return {
		TopTabs: Object.assign((): ReactNode => <Text>tabs</Text>, {
			Protected: (): null => null, Screen: (): null => null
		})
	};
});

jest.mock("@/src/store/usePlayerProfile", () => ({ usePlayerProfile: jest.fn() }));

jest.mock("@/src/collectors/CollectorsContext", () => ({
	useCollectors: (): object => ({
		open: [], track: jest.fn(), react: jest.fn(), isAnswerPending: (): boolean => false, answerWithoutShowing: jest.fn()
	})
}));

jest.mock("@/src/journey/useJourney", () => ({
	useJourney: (): object => ({
		progress: null, tabs: ["adventure"], nextStep: null, unannounced: null, isNew: (): boolean => false, announce: jest.fn(), visit: jest.fn()
	})
}));

jest.mock("@/src/store/AppState", () => require("@/src/testing/fakeAppState").fakeAppState.hooks);
jest.mock("@/src/store/useReportActions", () => ({ useReportView: (): object => ({ status: "loading" }) }));
let mockContest: ContestView | null = null;
jest.mock("@/src/onboarding/Contest", () => ({ useContest: (): ContestView | null => mockContest }));
jest.mock("@/src/store/RoyalLetterStore", () => ({ useRoyalLetter: (): null => null }));
jest.mock("@/src/notifications/useNotifications", () => ({ useNotificationNavigation: (): void => undefined }));
jest.mock("@/src/notifications/PushRegistration", () => ({ usePushRegistration: (): void => undefined }));
jest.mock("@/src/notifications/ReportNotifications", () => ({ allowPermissionPrompt: (): void => undefined }));
jest.mock("@/src/components/AppNotificationToast", () => ({
	AppNotificationToast: (): null => null, useAppNotificationRefresh: (): void => undefined
}));
jest.mock("@/src/components/NewsToast", () => ({ NewsToast: (): null => null }));
jest.mock("@/src/store/NewsStore", () => ({ useNewsRefresh: (): void => undefined }));
jest.mock("@/src/components/MissionRewards", () => ({ MissionCompletedToast: (): null => null }));
jest.mock("@/src/components/BlessingActivatedToast", () => ({ BlessingActivatedToast: (): null => null }));
jest.mock("@/src/components/LevelUpToast", () => ({ LevelUpToast: (): null => null }));
jest.mock("@/src/components/CityStayScoreToast", () => ({ CityStayScoreToast: (): null => null }));
jest.mock("@/src/components/KingChallengeToast", () => ({ KingChallengeToast: (): null => null }));
jest.mock("@/src/components/MemorableMoment", () => ({ MemorableMomentOverlay: (): null => null }));

jest.mock("@/src/AppIcons", () => ({
	AppIcons: {
		getIcon: (path: string): string => `icon:${path}`,
		getIconOrNull: (): null => null
	}
}));

jest.mock("@/src/translations/i18n", () => ({
	i18n: {
		t: (key: string): string => key,
		tArray: (key: string): string[] => [key]
	}
}));

const mockedUsePlayerProfile = jest.mocked(usePlayerProfile);

function profileWithEffect(effect: string): void {
	mockedUsePlayerProfile.mockReturnValue({
		status: "ready",
		data: {
			pseudo: "Aster",
			level: 12,
			classId: 1,
			effect: {
				healed: effect === NO_EFFECT, timeLeft: 0, effect, hasTimeDisplay: false
			}
		} as ProfileRes
	});
}

const DEADLY_BIG_EVENT: ReportBigEventResultRes = {
	eventId: 25, possibilityId: "fight", outcomeId: "1", score: 0, experience: 0, health: -100, money: 0, energy: 0, gems: 0, tokens: 0
};

const DEADLY_SMALL_EVENT: SmallEventResultRes = {
	eventName: "SmallEventSmallBadPacket",
	data: {
		issue: "healthLost", amount: 20
	}
};

describe("death of the character", () => {
	beforeEach(() => {
		fakeAppState.reset();
		reportEventStore.reset();
		mockRouter.navigate.mockClear();
		mockPathname = "/";
	});

	it.each([
		[
			"a big event",
			ReportBigEventResultRes.wireName,
			DEADLY_BIG_EVENT,
			reportEventStore.clear
		],
		[
			"a small event",
			SmallEventResultRes.wireName,
			DEADLY_SMALL_EVENT,
			reportEventStore.clearAutomatic
		]
	])("tells the outcome of %s that killed the character before the death", async (_event, wireName, outcome, continueAfterOutcome) => {
		profileWithEffect(NO_EFFECT);
		await render(<TabLayout />);

		// Core sends the outcome, then the profile refreshed once the event is over says the character died.
		await act(async () => pushFromCore(wireName, outcome));
		profileWithEffect(PLAYER_EFFECTS.DEAD);
		await screen.rerender(<TabLayout />);

		expect(mockRouter.navigate).not.toHaveBeenCalled();

		// What the continue button under the outcome does.
		await act(async () => continueAfterOutcome());

		expect(mockRouter.navigate).toHaveBeenCalledWith(ADVENTURE_HOME);
	});

	it("keeps the tabs in sight, and brings the player back when a link leads to one that is closed", async () => {
		profileWithEffect(PLAYER_EFFECTS.DEAD);
		await render(<TabLayout />);
		expect(screen.getByText("tabs")).toBeTruthy();
		expect(mockRouter.navigate).toHaveBeenCalledTimes(1);

		mockPathname = "/profile";
		await screen.rerender(<TabLayout />);
		expect(mockRouter.navigate).toHaveBeenCalledTimes(1);

		mockPathname = "/guild";
		await screen.rerender(<TabLayout />);
		expect(mockRouter.navigate).toHaveBeenCalledTimes(2);
	});
});

/** The result of an action, on screen or not. */
function Reading({ shown }: { shown: boolean }): null {
	useDeclareOutcomeShown(shown);
	return null;
}

describe("end of the contest", () => {
	it("keeps the royal seal for once the new class has been read, as closing one window would take the other away", async () => {
		profileWithEffect(NO_EFFECT);
		fakeAppState.reset();
		fakeAppState.see(ONBOARDING_MOMENTS.CONTEST_JOINED);
		mockContest = { running: false } as ContestView;
		await render(<><TabLayout /><Reading shown /></>);
		expect(screen.queryByTestId("contest-seal")).toBeNull();

		await screen.rerender(<><TabLayout /><Reading shown={false} /></>);
		expect(screen.getByTestId("contest-seal")).toBeTruthy();
		mockContest = null;
	});
});
