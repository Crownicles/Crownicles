import { AffectionSheet } from "ws-packets/src/objects/Affection";
import {
	act, fireEvent, render, screen, waitFor, within
} from "@testing-library/react-native";
import {
	Animated, Linking, Platform
} from "react-native";
import { TRAVEL_DASH_MS } from "@/src/store/TravelDashStore";
import { ProfileRes } from "ws-packets/src/fromServer/profile/ProfileRes";
import { ReportTravelSummaryRes } from "ws-packets/src/fromServer/report/ReportTravelSummaryRes";
import { SmallEventResultRes } from "ws-packets/src/fromServer/smallEvents/SmallEventResultRes";
import Adventure, {
	getTravelMetrics, reportRefreshDelay, tokenOutcomeNeedsAcknowledgement
} from "@/app/(protected)/(tabs)/index";
import {
	ReportCityActionRes, ReportViewRes
} from "ws-packets/src/fromServer/report/ReportViewRes";
import {
	ReportCityActionReq, ReportViewReq
} from "ws-packets/src/fromClient/ReportViewReq";
import { REPORT_CITY_ACTION_RESULTS } from "ws-packets/src/objects/ReportView";
import { ReportReq } from "ws-packets/src/fromClient/ReportReq";
import { ReportReinforceSailReq } from "ws-packets/src/fromClient/ReportReinforceSailReq";
import { ReportReinforceSailRes } from "ws-packets/src/fromServer/report/ReportReinforceSailRes";
import { ReportUseTokensReq } from "ws-packets/src/fromClient/ReportUseTokensReq";
import { WakeUpReq } from "ws-packets/src/fromClient/ActivityExitReq";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	GAME_ENTITIES, gameKey
} from "@/src/store/GameEntities";
import { GameClient } from "@/src/networking/GameClient";
import {
	CITY_DATA_KINDS, CITY_REACTION_KINDS, GENERIC_REACTION_KINDS, REPORT_COLLECTOR_DATA_KINDS, SMALL_EVENT_DATA_KINDS, SMALL_EVENT_RECIPE_SHOP_SOURCES
} from "ws-packets/src/fromServer/collectors";
import { AppIcons } from "@/src/AppIcons";
import { usePlayerProfile } from "@/src/store/usePlayerProfile";
import { useGameQuery } from "@/src/store/useGameQuery";
import { useCollectors } from "@/src/collectors/CollectorsContext";
import { reportEventStore } from "@/src/collectors/ReportEventStore";
import { WebSocketClient } from "@/src/networking/WebSocketClient";
import { ReportUseTokensAcceptedRes } from "ws-packets/src/fromServer/report/ReportTokenRes";
import {
	ActivityExitOutcome, ActivityExitRes
} from "ws-packets/src/fromServer/report/ActivityExitRes";
import {
	ReportBigEventFightResultRes, ReportBigEventResultRes
} from "ws-packets/src/fromServer/report/ReportBigEventResultRes";
import { MissionsRes } from "ws-packets/src/fromServer/missions/MissionsRes";
import { InventoryRes } from "ws-packets/src/fromServer/inventory/InventoryRes";
import { MISSION_TYPES } from "ws-packets/src/objects/Mission";
import { useMissions } from "@/src/components/Missions";
import { i18n } from "@/src/translations/i18n";
import { fakeAppState } from "@/src/testing/fakeAppState";
import { travelAdvicePreference } from "@/src/preferences/TravelAdvicePreference";
import { fakeGameRules } from "@/src/testing/fakeGameRules";
import { PLAYER_EFFECTS } from "ws-packets/src/objects/PlayerUtility";
import {
	ADVENTURE_MISSIONS, ADVENTURE_TOOL_NAMES, ADVENTURE_TOOL_PARAM, NO_ADVENTURE_TOOL
} from "@/src/navigation/AdventureTools";

/** Delivers a packet exactly as Core pushes it through the socket. */
/** What an animation calls once it ends, as `start` receives it. */
type AnimationEnd = Parameters<Animated.CompositeAnimation["start"]>[0];

function pushFromCore(wireName: string, packet: object): void {
	Reflect.get(WebSocketClient.getInstance(), "pushedPacketRegistry").dispatch(wireName, packet);
}

const mockNavigate = jest.fn();
const mockPush = jest.fn();
const mockSearchParams = jest.fn((): Record<string, string> => ({}));
const mockTabPress: { listener: (() => void) | null } = { listener: null };

jest.mock("expo-router", () => ({
	useFocusEffect: (): void => undefined,
	useSegments: (): string[] => ["(protected)", "(tabs)"],
	useRouter: (): object => ({
		push: mockPush, navigate: mockNavigate, setParams: jest.fn()
	}),
	useLocalSearchParams: (): Record<string, string> => mockSearchParams(),
	useNavigation: (): object => ({
		isFocused: (): boolean => true,
		addListener: (_event: string, listener: () => void): () => void => {
			mockTabPress.listener = listener;
			return (): void => undefined;
		}
	})
}));

jest.mock("@/src/store/useGameQuery", () => ({
	useGameQuery: jest.fn()
}));

jest.mock("@/src/store/AppState", () => require("@/src/testing/fakeAppState").fakeAppState.hooks);

jest.mock("@/src/store/usePlayerProfile", () => ({
	usePlayerProfile: jest.fn()
}));

jest.mock("@/src/collectors/CollectorsContext", () => ({
	useCollectors: jest.fn()
}));

jest.mock("@/src/components/Missions", () => ({
	useMissions: jest.fn((): object => ({ status: "loading" })),
	Missions: (): null => null
}));

jest.mock("expo-secure-store", () => ({
	getItem: (): null => null, setItem: jest.fn()
}));

const mockQueryClient = { invalidateQueries: jest.fn(() => Promise.resolve()) };

jest.mock("@tanstack/react-query", () => ({
	useQueryClient: (): typeof mockQueryClient => mockQueryClient
}));

jest.mock("@/src/AppIcons", () => ({
	AppIcons: {
		getIcon: (path: string): string => `icon:${path}`,
		getIconOrNull: jest.fn(() => null)
	}
}));

jest.mock("@/src/translations/i18n", () => ({
	i18n: {
		t: (key: string): string => key,
		tArray: jest.fn((key: string): string[] => [`${key}:only`]),
		tArrayWithoutCommands: jest.fn((key: string): string[] => [`${key}:only`])
	}
}));

const mockedUseGameQuery = jest.mocked(useGameQuery);
const mockedUsePlayerProfile = jest.mocked(usePlayerProfile);
const mockedUseCollectors = jest.mocked(useCollectors);
const mockedAppIcons = jest.mocked(AppIcons);

function report(showEnergy = false): ReportTravelSummaryRes {
	return {
		startMap: {
			id: 1, type: "main"
		},
		endMap: {
			id: 2, type: "main"
		},
		startTime: Date.now() - 60_000,
		arriveTime: Date.now() + 3_600_000,
		lastStopTime: Date.now() - 60_000,
		nextStopTime: Date.now() + 600_000,
		isOnBoat: false,
		points: {
			show: true, cumulated: 42
		},
		energy: {
			show: showEnergy, current: 8, max: 10
		},
		tokens: {
			cost: 1, canAfford: true
		},
		isInCity: false
	};
}

function mockReport(travel = report(), reportReady = false): ReportViewRes {
	const view = Object.assign(new ReportViewRes(), {
		travel, reportReady
	});
	mockedUseGameQuery.mockReturnValue({
		status: "ready", data: view
	});
	return view;
}

/** A player on the road whose inventory holds, or not, the Cœur sylvestre. */
function mockRoadWithHeart(hasRemoteHarvestTalisman: boolean): void {
	const view = mockReport();
	const inventory = Object.assign(new InventoryRes(), {
		foundPlayer: true, hasRemoteHarvestTalisman
	});
	mockedUseGameQuery.mockImplementation(entity => ({
		status: "ready", data: entity === GAME_ENTITIES.INVENTORY ? inventory : view
	}));
}

/** A contest candidate whose current campaign mission is the given one, at its campaign position. */
function mockContestAt(missionId: string): void {
	const campaignProgression = fakeGameRules.onboardingTrials.flatMap(trial => trial.missions).findIndex(id => id === missionId) + 1;
	jest.mocked(useMissions).mockReturnValue({
		status: "ready",
		data: {
			campaignProgression,
			missions: [
				{
					missionId, missionType: MISSION_TYPES.CAMPAIGN, missionVariant: 0, missionObjective: 1, numberDone: 0
				}
			]
		} as unknown as MissionsRes
	});
}

function mockCity(): ReportViewRes {
	const view = mockReport({
		...report(), isInCity: true
	});
	view.city = {
		data: {
			type: CITY_DATA_KINDS.CITY,
			data: {
				mapLocationId: 10, mapTypeId: "ci", availableServices: []
			}
		},
		actions: [
			{
				id: "a".repeat(64),
				reaction: {
					type: CITY_REACTION_KINDS.EXIT, data: {}
				}
			}
		]
	};
	return view;
}

function profile(): ProfileRes {
	return {
		effect: {
			healed: false, timeLeft: 0, effect: "none", hasTimeDisplay: false
		},
		health: {
			value: 75, max: 100
		},
		stats: {
			energy: {
				value: 8, max: 10
			},
			attack: 12,
			defense: 9,
			speed: 7,
			breath: {
				base: 3, max: 8, regen: 1
			}
		},
		missions: {
			gems: 3, campaignProgression: 4
		},
		level: 12,
		experience: {
			value: 100, max: 900
		},
		pseudo: "Aster",
		money: 1_240,
		tokens: {
			value: 2, max: 5
		},
		rank: {
			unranked: false, rank: 4, numberOfPlayers: 20, score: 12_345
		}
	} as ProfileRes;
}

/** A fusion the player only loses in a bed, which the next city offers. */
const AFFECTION_SHEET: AffectionSheet = {
	affectionId: "hypothermia",
	endTime: Date.now() + 3_600_000,
	effects: ["spreadHealthLossRatio"],
	remedies: [
		{
			remedy: "bed", source: "cityInn", atHand: true, cure: {}
		}
	]
};

describe("Adventure screen", () => {
	afterEach(() => jest.restoreAllMocks());
	beforeEach((): void => {
		jest.clearAllMocks();
		fakeAppState.reset();
		jest.mocked(i18n.tArray).mockImplementation((key: string): string[] => [`${key}:only`]);
		jest.mocked(i18n.tArrayWithoutCommands).mockImplementation((key: string): string[] => [`${key}:only`]);
		jest.mocked(useMissions).mockReturnValue({ status: "loading" });
		mockedUsePlayerProfile.mockReturnValue({
			status: "ready", data: profile()
		});
		mockedUseCollectors.mockReturnValue({
			open: [], track: jest.fn(), react: jest.fn(), isAnswerPending: jest.fn(() => false), answerWithoutShowing: jest.fn()
		});
	});

	it("matches the travel report composition from the mobile mockup", async () => {
		mockReport();

		await render(<Adventure />);

		expect(screen.getByText("app:adventure.travel.title")).toBeTruthy();
		expect(screen.getByText("app:adventure.fields.timeRemaining")).toBeTruthy();
		expect(screen.getByText("app:adventure.fields.nextStop")).toBeTruthy();
		expect(screen.getByText("app:adventure.quick.advanceWithCost")).toBeTruthy();
		expect(screen.queryByText("app:adventure.sections.status")).toBeNull();
	});

	it("advances in a single tap: the token confirmation is answered without being shown", async () => {
		mockReport();
		const confirmation: ReactionCollectorCreation = {
			id: "use-tokens",
			endTime: Date.now() + 60_000,
			data: {
				type: REPORT_COLLECTOR_DATA_KINDS.USE_TOKENS,
				data: {
					cost: 1, playerTokens: 5
				}
			},
			reactions: [
				{
					type: GENERIC_REACTION_KINDS.REFUSE, data: {}
				}, {
					type: GENERIC_REACTION_KINDS.ACCEPT, data: {}
				}
			]
		};
		const request = jest.spyOn(GameClient, "request").mockResolvedValueOnce({
			kind: "answer", packet: confirmation
		});

		await render(<Adventure />);
		await fireEvent.press(screen.getByText("app:adventure.quick.advanceWithCost"));

		expect(request.mock.calls[0][0]).toBeInstanceOf(ReportUseTokensReq);
		const collectors = mockedUseCollectors.mock.results[0].value;
		expect(collectors.answerWithoutShowing).toHaveBeenCalledWith("use-tokens", 1);
		expect(collectors.track).not.toHaveBeenCalled();
		expect(screen.queryByText("app:adventure.tokens.use.title")).toBeNull();
	});

	it("dashes to the stop reached with the tokens, then opens it, instead of leaving the tile silent", async () => {
		mockReport();
		const confirmation: ReactionCollectorCreation = {
			id: "use-tokens",
			endTime: Date.now() + 60_000,
			data: {
				type: REPORT_COLLECTOR_DATA_KINDS.USE_TOKENS,
				data: {
					cost: 1, playerTokens: 5
				}
			},
			reactions: [
				{
					type: GENERIC_REACTION_KINDS.ACCEPT, data: {}
				}, {
					type: GENERIC_REACTION_KINDS.REFUSE, data: {}
				}
			]
		};
		const request = jest.spyOn(GameClient, "request")
			.mockResolvedValueOnce({
				kind: "answer", packet: confirmation
			})
			.mockResolvedValueOnce({
				kind: "alternative", packetName: SmallEventResultRes.wireName, packet: new SmallEventResultRes()
			});

		const runTiming = Animated.timing;
		const dash: { finish?: AnimationEnd } = {};

		// Jest's native driver ends any animation after 16 ms: the test holds the dash itself rather than racing it.
		jest.spyOn(Animated, "timing").mockImplementation((value, config) => {
			const animation = runTiming(value, config);
			return config.duration === TRAVEL_DASH_MS
				? {
					...animation,
					start: (callback?: AnimationEnd): void => {
						dash.finish = callback;
					}
				}
				: animation;
		});

		await render(<Adventure />);
		await fireEvent.press(screen.getByText("app:adventure.quick.advanceWithCost"));
		expect(request).toHaveBeenCalledTimes(1);

		await act(async () => pushFromCore(ReportUseTokensAcceptedRes.wireName, {
		}));
		expect(dash.finish).toBeDefined();
		expect(request).toHaveBeenCalledTimes(1);

		await act(async () => dash.finish?.({ finished: true }));
		await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
		expect(request.mock.calls[1][0]).toBeInstanceOf(ReportReq);
		reportEventStore.clearTokens();
	});

	it("welcomes the character who has not set off, and waits for them to leave", async () => {
		mockedUseGameQuery.mockReturnValue({
			status: "ready", data: Object.assign(new ReportViewRes(), { reportReady: true })
		});
		const request = jest.spyOn(GameClient, "request").mockResolvedValueOnce({
			kind: "alternative", packetName: SmallEventResultRes.wireName, packet: new SmallEventResultRes()
		});
		await render(<Adventure />);
		expect(screen.getByText("app:welcome.title")).toBeTruthy();
		expect(request).not.toHaveBeenCalled();
		await fireEvent.press(screen.getByText("app:welcome.depart"));
		await waitFor(() => expect(request).toHaveBeenCalledTimes(1), { timeout: 4_000 });
		expect(request.mock.calls[0][0]).toBeInstanceOf(ReportReq);
	});

	it("keeps a newcomer's screen free of what their next levels will open", async () => {
		mockReport();
		mockedUsePlayerProfile.mockReturnValue({
			status: "ready",
			data: {
				...profile(),
				level: 5,
				experience: {
					value: 40, max: 250
				}
			} as ProfileRes
		});
		await render(<Adventure />);
		expect(screen.queryByText(/app:journey\.features/)).toBeNull();
		expect(screen.queryByText("app:utilities.unlock")).toBeNull();
		expect(screen.getByText("app:profile.titles.missions")).toBeTruthy();
	});

	it("leads a candidate who just set off to the missions, where the first reward waits", async () => {
		mockReport({
			...report(), tokens: undefined
		});
		mockContestAt("commandMission");
		await render(<Adventure />);

		await fireEvent.press(screen.getByText("app:contest.tips.openMissions"));

		expect(mockNavigate).toHaveBeenCalledWith(ADVENTURE_MISSIONS);
	});

	it("opens the missions another screen asked for", async () => {
		mockReport();
		mockSearchParams.mockReturnValueOnce({ [ADVENTURE_TOOL_PARAM]: ADVENTURE_TOOL_NAMES.MISSIONS });
		await render(<Adventure />);
		expect(within(screen.getByTestId("swipe-back")).getByText("app:profile.titles.missions")).toBeTruthy();
	});

	it("puts the open tool away when another screen asks for the adventure itself", async () => {
		mockReport();
		mockSearchParams.mockReturnValueOnce({ [ADVENTURE_TOOL_PARAM]: ADVENTURE_TOOL_NAMES.MISSIONS });
		const view = await render(<Adventure />);
		mockSearchParams.mockReturnValueOnce({ [ADVENTURE_TOOL_PARAM]: NO_ADVENTURE_TOOL });
		await view.rerender(<Adventure />);
		expect(screen.queryByTestId("swipe-back")).toBeNull();
	});

	it("offers no way to advance while the road has no token to spend on it", async () => {
		mockReport({
			...report(), tokens: undefined
		});
		await render(<Adventure />);
		expect(screen.queryByText("app:adventure.quick.advanceWithCost")).toBeNull();
		expect(screen.queryByText("app:adventure.quick.getTokens")).toBeNull();
		expect(screen.getByText("app:adventure.continueReport")).toBeTruthy();
	});

	it("shows a candidate how a token buys time on the road, until they spend one", async () => {
		mockReport();
		mockContestAt("findOrBuyItem");
		jest.spyOn(GameClient, "request").mockResolvedValue({ kind: "timeout" });
		await render(<Adventure />);
		expect(screen.getByTestId("guide-tip-tokens")).toBeTruthy();

		await fireEvent.press(screen.getByText("app:adventure.quick.advanceWithCost"));

		expect(screen.queryByTestId("guide-tip-tokens")).toBeNull();
	});

	it("explains once why a mishap holds the candidate back", async () => {
		mockReport({
			...report(), effect: PLAYER_EFFECTS.OCCUPIED, effectEndTime: Date.now() + 1_800_000
		});
		mockContestAt("findOrBuyItem");
		await render(<Adventure />);

		await fireEvent.press(screen.getByText("app:contest.tips.understood"));

		expect(screen.queryByTestId("guide-tip-occupied")).toBeNull();
	});

	it("keeps the missions one tap away once every part of the game is open", async () => {
		mockReport();
		await render(<Adventure />);
		expect(screen.queryByText("app:utilities.unlock")).toBeNull();
		await fireEvent.press(screen.getByText("app:profile.titles.missions"));
		expect(within(screen.getByTestId("swipe-back")).getByText("app:profile.titles.missions")).toBeTruthy();
	});

	it("opens the garden from the road once the Cœur sylvestre is owned, as /garden does on Discord", async () => {
		mockRoadWithHeart(true);
		await render(<Adventure />);
		await fireEvent.press(screen.getByText("app:city.titles.garden"));
		expect(mockPush).toHaveBeenCalledWith({
			pathname: "/home/[service]", params: { service: "garden" }
		});
	});

	it("leaves the garden to the home city while the Cœur sylvestre is not owned", async () => {
		mockRoadWithHeart(false);
		await render(<Adventure />);
		expect(screen.getByText("app:profile.titles.missions")).toBeTruthy();
		expect(screen.queryByText("app:city.titles.garden")).toBeNull();
	});

	it("goes back to the adventure when its tab is tapped over the missions", async () => {
		mockReport();
		await render(<Adventure />);
		await fireEvent.press(screen.getByText("app:profile.titles.missions"));
		expect(within(screen.getByTestId("swipe-back")).getByText("app:profile.titles.missions")).toBeTruthy();
		await act(async () => mockTabPress.listener?.());
		await waitFor(() => expect(screen.queryByTestId("swipe-back")).toBeNull());
	});

	it("shows a passive city and sends a city action only when the player chooses to leave", async () => {
		mockCity();
		const request = jest.spyOn(GameClient, "request").mockResolvedValue({
			kind: "answer", packet: Object.assign(new ReportCityActionRes(), { result: REPORT_CITY_ACTION_RESULTS.EXECUTED })
		});
		await render(<Adventure />);
		expect(screen.getByText("app:city.titles.eyebrow")).toBeTruthy();
		expect(request).not.toHaveBeenCalled();
		await fireEvent.press(screen.getByText("app:city.resumeRoad"));
		expect(request).toHaveBeenCalledTimes(1);
		expect(request.mock.calls[0][0]).toBeInstanceOf(ReportCityActionReq);
		expect(request.mock.calls[0][0]).toMatchObject({
			mapLocationId: 10, actionId: "a".repeat(64)
		});
		expect(mockedUseCollectors.mock.results[0].value.track).not.toHaveBeenCalled();
	});

	it("keeps a recovered token confirmation visible above the passive city", async () => {
		mockCity();
		const react = jest.fn();
		mockedUseCollectors.mockReturnValue({
			open: [
				{
					id: "city-token-confirmation",
					endTime: Date.now() + 60_000,
					data: {
						type: REPORT_COLLECTOR_DATA_KINDS.USE_TOKENS,
						data: {
							cost: 1, playerTokens: 5
						}
					},
					reactions: [
						{
							type: GENERIC_REACTION_KINDS.ACCEPT, data: {}
						}, {
							type: GENERIC_REACTION_KINDS.REFUSE, data: {}
						}
					]
				}
			],
			track: jest.fn(),
			react,
			isAnswerPending: jest.fn(() => false),
			answerWithoutShowing: jest.fn()
		});
		await render(<Adventure />);
		expect(screen.getByText("app:city.titles.eyebrow")).toBeTruthy();
		await fireEvent.press(screen.getByText("app:adventure.tokens.use.confirm"));
		expect(react).toHaveBeenCalledWith("city-token-confirmation", 0);
	});

	it("closes the travel report with an advice, like the Discord report does", async () => {
		mockReport();

		await render(<Adventure />);

		expect(screen.getByText("advices:advices:only")).toBeTruthy();
	});

	it("keeps the advices away from a newcomer, who has the guide to follow", async () => {
		mockReport();
		mockedUsePlayerProfile.mockReturnValue({
			status: "ready",
			data: {
				...profile(), level: 4
			} as ProfileRes
		});

		await render(<Adventure />);

		expect(screen.queryByText("advices:advices:only")).toBeNull();
	});

	it("leaves the advices out once the player turns them off in the settings", async () => {
		mockReport();
		travelAdvicePreference.set(false);

		await render(<Adventure />);

		expect(screen.queryByText("advices:advices:only")).toBeNull();
		travelAdvicePreference.set(true);
	});

	it("does not suggest Discord commands in the travel advice", async () => {
		jest.mocked(i18n.tArray).mockReturnValue(["Utilisez la commande /idea !"]);
		jest.mocked(i18n.tArrayWithoutCommands).mockReturnValue(["Garder de l'argent de côté est judicieux."]);
		mockReport();

		await render(<Adventure />);

		expect(screen.getByText("Garder de l'argent de côté est judicieux.")).toBeTruthy();
		expect(screen.queryByText("Utilisez la commande /idea !")).toBeNull();
	});

	it("opens the link written in a travel advice in the browser", async () => {
		jest.mocked(i18n.tArrayWithoutCommands).mockReturnValue(["Vous voulez apprendre à jouer ? Lisez le guide du joueur ! https://guide.crownicles.com/"]);
		const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
		mockReport();

		await render(<Adventure />);
		await fireEvent.press(screen.getByRole("link", { name: "https://guide.crownicles.com/" }));

		expect(openURL).toHaveBeenCalledWith("https://guide.crownicles.com/");
		openURL.mockRestore();
	});

	it("names the last mini-event in the title, like the Discord report does", async () => {
		const afterSmallEvent = report();
		afterSmallEvent.lastSmallEventId = "lottery";
		mockReport(afterSmallEvent);
		mockedAppIcons.getIconOrNull.mockImplementation((path: string) => path === "smallEvents.lottery" ? "icon:lottery" : null);

		await render(<Adventure />);

		expect(screen.getByText("app:adventure.travel.titleWithLastEvent")).toBeTruthy();
		expect(screen.queryByText("app:adventure.travel.title")).toBeNull();
	});

	it("only names the destination under the travel title", async () => {
		mockReport();

		await render(<Adventure />);

		expect(screen.getByText("app:adventure.travel.heading")).toBeTruthy();
	});

	it("offers to buy tokens instead of advancing when the player cannot afford it", async () => {
		const poor = report();
		poor.tokens = {
			cost: 3, canAfford: false
		};
		mockReport(poor);

		await render(<Adventure />);

		expect(screen.getByText("app:adventure.quick.getTokens")).toBeTruthy();
		expect(screen.queryByText("app:adventure.quick.advanceWithCost")).toBeNull();
	});

	it("counts the last minute of the whole trip in seconds, like the next stop", async () => {
		mockReport({
			...report(), arriveTime: Date.now() + 30_000, nextStopTime: Date.now() + 60_000
		});

		await render(<Adventure />);

		expect(screen.getByText("app:adventure.fields.timeRemaining")).toBeTruthy();
		expect(screen.getByText("app:adventure.duration.seconds")).toBeTruthy();
	});

	it("says the traveller has arrived instead of counting zero minutes", async () => {
		const arrived = {
			...report(), startTime: Date.now() - 7_200_000, arriveTime: Date.now() - 60_000, nextStopTime: Date.now() - 60_000
		};
		mockReport(arrived, true);

		await render(<Adventure />);

		expect(screen.getByText("app:adventure.travel.arrivedTitle")).toBeTruthy();
		expect(screen.getByText("app:adventure.travel.arrivedSubtitle")).toBeTruthy();
		expect(screen.queryByText("app:adventure.fields.timeRemaining")).toBeNull();
		expect(screen.queryByText("app:adventure.fields.nextStop")).toBeNull();
	});

	it("keeps the time an alteration cost once it is over, so the traveller is not shown as arrived too early", async () => {
		const cured = {
			...report(),
			startTime: Date.now() - 60 * 60_000,
			arriveTime: Date.now() + 10 * 60_000,
			nextStopTime: Date.now() + 5 * 60_000,
			effectDuration: 30 * 60_000
		};
		mockReport(cured);

		await render(<Adventure />);

		expect(screen.queryByText("app:adventure.travel.arrivedTitle")).toBeNull();
		expect(screen.getByText("app:adventure.fields.timeRemaining")).toBeTruthy();
	});

	it("offers only the free report once it is ready, so no token is wasted", async () => {
		mockReport(report(), true);

		await render(<Adventure />);

		expect(screen.queryByText("app:adventure.quick.advanceWithCost")).toBeNull();
		expect(screen.getByRole("button", { name: "app:adventure.continueReport" })).toBeTruthy();
	});

	it("merges the token advance into the single journey action while the report waits", async () => {
		mockReport();

		await render(<Adventure />);

		expect(screen.getByText("app:adventure.quick.advanceWithCost")).toBeTruthy();
		expect(screen.queryByText("app:adventure.tokenSkip")).toBeNull();
		expect(screen.queryByText("app:adventure.continueReport")).toBeNull();
	});

	it("shows the energy left for the fights in place of the points, on the island", async () => {
		mockReport(report(true));

		await render(<Adventure />);

		expect(await screen.findByText("app:vitals.energy")).toBeTruthy();
		expect(screen.getByText("8 / 10")).toBeTruthy();
		expect(screen.queryByTestId("vitals-score")).toBeNull();
	});

	it("keeps health, total points and purse above the report", async () => {
		mockReport();

		await render(<Adventure />);

		expect(screen.getByText("75 / 100")).toBeTruthy();
		expect(screen.queryByText("8 / 10")).toBeNull();
		expect(within(screen.getByTestId("vitals-score")).getByText("12,345")).toBeTruthy();
		expect(screen.getByLabelText("icon:unitValues.money")).toBeTruthy();
		expect(screen.getByText("1,240")).toBeTruthy();
		expect(screen.getByLabelText("icon:unitValues.gem")).toBeTruthy();
		expect(screen.getByText("3")).toBeTruthy();
		expect(screen.getByText("2")).toBeTruthy();
	});

	it.each([
		{
			island: false, first: "score", absent: "energy"
		},
		{
			island: true, first: "energy", absent: "score"
		}
	])("explains the figures of the band on a press (island: $island)", async ({
		island, first, absent
	}) => {
		mockReport(island ? report(true) : report());

		await render(<Adventure />);
		await screen.findByText(island ? "app:vitals.energy" : "app:vitals.points");
		expect(screen.queryByText("app:vitals.purse.title")).toBeNull();
		await fireEvent.press(screen.getByRole("button", { name: "app:vitals.purse.title" }));

		for (const unit of [
			first,
			"money",
			"gem",
			"token"
		]) {
			expect(screen.getByText(`app:vitals.purse.${unit}`)).toBeTruthy();
		}
		expect(screen.queryByText(`app:vitals.purse.${absent}`)).toBeNull();
	});

	it("keeps the travel report visible behind the token confirmation", async () => {
		mockReport();
		mockedUseCollectors.mockReturnValue({
			open: [
				{
					id: "use-tokens",
					endTime: Date.now() + 60_000,
					data: {
						type: REPORT_COLLECTOR_DATA_KINDS.USE_TOKENS,
						data: {
							cost: 2, playerTokens: 5
						}
					},
					reactions: [
						{
							type: GENERIC_REACTION_KINDS.ACCEPT, data: {}
						},
						{
							type: GENERIC_REACTION_KINDS.REFUSE, data: {}
						}
					]
				}
			],
			track: jest.fn(),
			react: jest.fn(),
			isAnswerPending: jest.fn(() => false),
			answerWithoutShowing: jest.fn()
		});

		await render(<Adventure />);

		expect(screen.getByText("app:adventure.travel.title")).toBeTruthy();
		expect(screen.getByText("app:adventure.tokens.use.title")).toBeTruthy();
	});

	it("keeps a recovered token confirmation actionable when Core blocks the report", async () => {
		mockedUseGameQuery.mockReturnValue({
			status: "empty", packetName: "Blocked"
		});
		mockedUseCollectors.mockReturnValue({
			open: [
				{
					id: "recovered-use-tokens",
					endTime: Date.now() + 60_000,
					data: {
						type: REPORT_COLLECTOR_DATA_KINDS.USE_TOKENS,
						data: {
							cost: 1, playerTokens: 5
						}
					},
					reactions: [
						{
							type: GENERIC_REACTION_KINDS.ACCEPT, data: {}
						},
						{
							type: GENERIC_REACTION_KINDS.REFUSE, data: {}
						}
					]
				}
			],
			track: jest.fn(),
			react: jest.fn(),
			isAnswerPending: jest.fn(() => false),
			answerWithoutShowing: jest.fn()
		});

		await render(<Adventure />);

		expect(screen.getByText("app:adventure.tokens.use.title")).toBeTruthy();
		expect(screen.getByText("app:adventure.tokens.use.confirm")).toBeTruthy();
	});

	it("routes a PVE island invitation into the Adventure screen", async () => {
		mockedUseGameQuery.mockReturnValue({
			status: "empty", packetName: "Blocked"
		});
		mockedUseCollectors.mockReturnValue({
			open: [
				{
					id: "pve-island",
					endTime: Date.now() + 60_000,
					data: {
						type: SMALL_EVENT_DATA_KINDS.PVE_ISLAND,
						data: {
							price: 3,
							energy: {
								current: 80, max: 100
							}
						}
					},
					reactions: [
						{
							type: GENERIC_REACTION_KINDS.ACCEPT, data: {}
						},
						{
							type: GENERIC_REACTION_KINDS.REFUSE, data: {}
						}
					]
				}
			],
			track: jest.fn(),
			react: jest.fn(),
			isAnswerPending: jest.fn(() => false),
			answerWithoutShowing: jest.fn()
		});

		await render(<Adventure />);

		expect(screen.getByText(/smallEvents:goToPVEIsland\.stories:only/)).toBeTruthy();
		expect(screen.queryByText("app:collector.pending")).toBeNull();
	});

	it("smiles next to the title when nothing holds the player back", async () => {
		mockReport();
		mockedAppIcons.getIconOrNull.mockImplementation((path: string) => ({
			"effects.none": "😃", "mapTypes.main": "🌲"
		})[path] ?? null);

		await render(<Adventure />);

		expect(screen.getByLabelText("😃")).toBeTruthy();

		// Only the two ends of the travel path still show the map type.
		expect(screen.getAllByLabelText("🌲")).toHaveLength(2);
	});

	it("shows the affection of the player with its remedies one tap away", async () => {
		mockReport(Object.assign(report(), { affectionSheet: AFFECTION_SHEET }));

		await render(<Adventure />);

		expect(screen.getByText("models:alterations.names.hypothermia")).toBeTruthy();
		await fireEvent.press(screen.getByText("models:alterations.names.hypothermia"));
		expect(screen.getByText("models:alterations.effects.spreadHealthLossRatio")).toBeTruthy();
		expect(screen.getByText("models:alterations.remedies.bed")).toBeTruthy();
		expect(screen.getByText("app:affection.atHand")).toBeTruthy();
	});

	it("warns a player one blow away from death, and reminds them of their debt", async () => {
		mockReport(Object.assign(report(), {
			healthAlert: { alert: "oneHit", heals: { potion: false, inn: false, homeBed: false } }, debt: 320, debtShortfall: 0
		}));

		await render(<Adventure />);

		expect(within(screen.getByTestId("health-alert")).getByText("commands:report.healthAlert.oneHit")).toBeTruthy();
		expect(screen.queryByText(/healsInReach/u)).toBeNull();
		expect(screen.getByText("app:adventure.travel.titleThreatened")).toBeTruthy();
		expect(screen.getByText("commands:report.debt.enough")).toBeTruthy();
	});

	it.each([
		{
			place: "on the road", island: false, debt: undefined, advice: "commands:report.healthAlert.lowHealthWithoutHeals"
		},
		{
			place: "on the road, in debt", island: false, debt: 320, advice: "commands:report.healthAlert.lowHealthWithoutHealsInDebt"
		},
		{
			place: "on the island, which has no inn", island: true, debt: 320, advice: "app:adventure.lowHealthOnIsland"
		},
		{
			place: "on the boat back to the towns", island: true, startMap: {
				id: 1999, type: "pveExit"
			}, debt: undefined, advice: "commands:report.healthAlert.lowHealthWithoutHeals"
		}
	])("advises a weak player without heals $place", async ({
		island, startMap, debt, advice
	}) => {
		mockReport(Object.assign(report(), {
			...startMap ? { startMap } : {},
			healthAlert: { alert: "lowHealth", heals: { potion: false, inn: false, homeBed: false } },
			...debt ? { debt } : {},
			...island
				? { energy: {
					show: true, current: 80, max: 100
				} }
				: {}
		}));
		await render(<Adventure />);
		expect(within(screen.getByTestId("health-alert")).getByText(advice)).toBeTruthy();
	});

	it("offers the heals in reach to a player one blow away from death", async () => {
		mockReport(Object.assign(report(), { healthAlert: {
			alert: "oneHit",
			heals: {
				potion: true, inn: false, homeBed: false
			}
		} }));

		await render(<Adventure />);

		expect(within(screen.getByTestId("health-alert")).getByText(/healsInReach[^]*heals\.potion/u)).toBeTruthy();
	});

	it.each([
		[
			"jailed", {
				effect: "jailed", effectDuration: 60_000, effectEndTime: Date.now() + 60_000
			}
		],
		["boat", { isOnBoat: true }],
		[
			"island", { energy: {
				show: true, current: 8, max: 10
			} }
		]
	])("says why the button waits where tokens are of no use, without an advice about them (%s)", async (place, changes) => {
		mockReport(Object.assign(report(), { tokens: undefined }, changes));

		await render(<Adventure />);

		expect(screen.getByText(`app:adventure.waiting.${place}`)).toBeTruthy();
		expect(screen.queryByText("app:adventure.adviceIntro")).toBeNull();
	});

	it("no longer says all is well to a player an affection weighs on", async () => {
		mockReport(Object.assign(report(), { affectionSheet: AFFECTION_SHEET }));

		await render(<Adventure />);

		expect(screen.getByText("app:adventure.travel.titleAffected")).toBeTruthy();
	});

	it("leads from a remedy the player carries to the inventory it is drunk from", async () => {
		mockReport(Object.assign(report(), { affectionSheet: {
			...AFFECTION_SHEET,
			remedies: [
				{
					remedy: "hotSoup", source: "inventory", atHand: true, cure: {}
				}
			]
		} }));
		jest.replaceProperty(Platform, "OS", "android");

		await render(<Adventure />);
		await fireEvent.press(screen.getByText("models:alterations.names.hypothermia"));
		await fireEvent.press(screen.getByText("models:alterations.remedies.hotSoup"));

		expect(mockNavigate).toHaveBeenCalledWith({
			pathname: "/profile/inventory", params: { fromTab: "index" }
		}, { withAnchor: true });
		expect(screen.queryByText("models:alterations.remedies.hotSoup")).toBeNull();
	});

	it("wakes a sleeping player up from the report, then tells what it cost them", async () => {
		const asleep = report();
		asleep.effect = "sleeping";
		asleep.effectDuration = 30 * 60_000;
		asleep.effectEndTime = Date.now() + asleep.effectDuration;
		asleep.tokens = undefined;
		asleep.wakeUp = { tiredDuration: 60 * 60_000 };
		mockReport(asleep);
		const outcome: ActivityExitOutcome = {
			type: "wokeUp",
			affection: {
				id: "tired", endTime: Date.now() + 60 * 60_000
			}
		};
		const request = jest.spyOn(GameClient, "request").mockResolvedValueOnce({
			kind: "answer", packet: Object.assign(new ActivityExitRes(), { outcome })
		});

		await render(<Adventure />);
		expect(screen.queryByText("app:adventure.continueReport")).toBeNull();
		await fireEvent.press(screen.getByText("models:alterations.exits.forcedWake"));
		expect(request.mock.calls[0][0]).toBeInstanceOf(WakeUpReq);

		await act(async () => pushFromCore(ActivityExitRes.wireName, { outcome }));
		expect(screen.getByText("commands:report.wakeUpDescription")).toBeTruthy();
		expect(screen.getByText("models:alterations.names.tired")).toBeTruthy();
		await act(async () => reportEventStore.clearActivityExit());
	});

	it("offers to reinforce the sail on the boat back, then tells the crossing it shortens", async () => {
		const sailing = report();
		sailing.sail = { canReinforce: true };
		mockReport(sailing);
		const request = jest.spyOn(GameClient, "request").mockResolvedValueOnce({
			kind: "answer", packet: new ReactionCollectorCreation()
		});

		await render(<Adventure />);
		await fireEvent.press(screen.getByText("commands:report.reinforceSail.button"));
		expect(request.mock.calls[0][0]).toBeInstanceOf(ReportReinforceSailReq);

		await act(async () => pushFromCore(ReportReinforceSailRes.wireName, { outcome: { type: "refused" } }));
		expect(screen.getByText("commands:report.reinforceSail.button")).toBeTruthy();

		await act(async () => pushFromCore(ReportReinforceSailRes.wireName, { outcome: {
			type: "reinforced", damage: "tear"
		} }));
		expect(screen.getByText("commands:report.reinforceSail.accept.tear")).toBeTruthy();

		await act(async () => pushFromCore(ReportReinforceSailRes.wireName, { outcome: { type: "unavailable" } }));
		expect(screen.getByText("commands:report.reinforceSail.unavailableDescription")).toBeTruthy();
		await fireEvent.press(screen.getByText("app:adventure.event.continue"));
		expect(screen.queryByText("commands:report.reinforceSail.unavailableDescription")).toBeNull();
	});

	it("says what the sail needs before any press, and nothing about it on land or once the report is ready", async () => {
		const sailing = report();
		sailing.sail = { canReinforce: false };
		mockReport(sailing);
		const { rerender } = await render(<Adventure />);
		expect(screen.getByText("commands:report.reinforceSail.buttonMissingMaterials")).toBeTruthy();

		mockReport(sailing, true);
		await rerender(<Adventure />);
		expect(screen.queryByText("commands:report.reinforceSail.button")).toBeNull();

		mockReport();
		await rerender(<Adventure />);
		expect(screen.queryByText("commands:report.reinforceSail.button")).toBeNull();
	});

	it("says how much health setting off again would take when the player has too little", async () => {
		const sore = report();
		sore.effect = "feetHurt";
		sore.effectDuration = 30 * 60_000;
		sore.effectEndTime = Date.now() + sore.effectDuration;
		sore.setOff = {
			healthCost: 12, canSetOff: false
		};
		mockReport(sore);

		await render(<Adventure />);

		expect(screen.getByRole("button", { name: /exits\.setOff/u })).toBeDisabled();
		expect(screen.getByText("app:adventure.exits.tooWeak")).toBeTruthy();
	});

	it("tells how the fight an event started ended, once its outcome has been read", async () => {
		mockReport();
		await render(<Adventure />);
		await act(async () => pushFromCore(ReportBigEventFightResultRes.wireName, {
			eventId: 20, possibilityId: "surpriseAttack", outcomeId: "0", monsterId: "wolf", won: false, experience: 0, health: -12, money: 0, lostScore: 40
		}));

		expect(screen.getByText("events:20.possibilities.surpriseAttack.fights.0.lost")).toBeTruthy();
		expect(screen.getByText("app:arena.defeat")).toBeTruthy();
		await fireEvent.press(screen.getByText("app:adventure.event.continue"));
		expect(screen.queryByText("app:arena.defeat")).toBeNull();
	});

	it("reloads the journey once the player leaves an event, which may have rerouted it after its collector closed", async () => {
		mockReport();
		const outcome: ReportBigEventResultRes = {
			eventId: 60, possibilityId: "end", outcomeId: "0", score: 0, experience: 0, health: 0, money: 1_500, energy: 0, gems: 0, tokens: 15
		};

		await render(<Adventure />);
		await act(async () => pushFromCore(ReportBigEventResultRes.wireName, outcome));
		mockQueryClient.invalidateQueries.mockClear();
		await fireEvent.press(screen.getByText("app:adventure.event.continue"));

		expect(reportEventStore.getSnapshot()).toBeNull();
		expect(mockQueryClient.invalidateQueries).toHaveBeenCalledWith({ queryKey: gameKey(GAME_ENTITIES.REPORT) });
		expect(mockQueryClient.invalidateQueries).toHaveBeenCalledWith({ queryKey: gameKey(GAME_ENTITIES.PROFILE) });
	});

	it("tells what Gaspard-Jo gave, then offers his recipe once the player moves on, as Discord tells both", async () => {
		mockReport();
		const offer: ReactionCollectorCreation = {
			id: "recipe-offer",
			endTime: Date.now() + 60_000,
			data: {
				type: SMALL_EVENT_DATA_KINDS.RECIPE_SHOP,
				data: {
					source: SMALL_EVENT_RECIPE_SHOP_SOURCES.GASPARD_JO,
					recipe: {
						recipeId: "championFeast", level: 7, recipeType: "PETFOOD_ULTIMATE"
					},
					recipeCost: 350
				}
			},
			reactions: [
				{
					type: GENERIC_REACTION_KINDS.ACCEPT, data: {}
				}, {
					type: GENERIC_REACTION_KINDS.REFUSE, data: {}
				}
			]
		};

		// RestWs sends the outcome Core folded into the offer just before the offer itself.
		await render(<Adventure />);
		await act(async () => pushFromCore(SmallEventResultRes.wireName, {
			eventName: "SmallEventUltimateFoodMerchantPacket", data: { interactionName: "item" }
		}));
		mockedUseCollectors.mockReturnValue({
			open: [offer], track: jest.fn(), react: jest.fn(), isAnswerPending: jest.fn(() => false), answerWithoutShowing: jest.fn()
		});
		await screen.rerender(<Adventure />);

		expect(screen.getByText(/smallEvents:ultimateFoodMerchant\.rewards\.item:only/)).toBeTruthy();
		expect(screen.queryByText(/smallEvents:recipeShop\.offer\.gaspardJo/)).toBeNull();

		await fireEvent.press(screen.getByText("app:adventure.smallEvent.continue"));

		expect(screen.getByText(/smallEvents:recipeShop\.offer\.gaspardJo/)).toBeTruthy();
		expect(screen.queryByText(/smallEvents:ultimateFoodMerchant\.rewards/)).toBeNull();
	});

	it("keeps token advance as the remedy for an occupied alteration", async () => {
		const occupied = report();
		occupied.effect = "occupied";
		occupied.effectDuration = 30 * 60_000;
		occupied.effectEndTime = Date.now() + occupied.effectDuration;
		occupied.isInCity = true;
		mockReport(occupied);

		await render(<Adventure />);

		expect(screen.getByText("app:adventure.quick.advanceWithCost")).toBeTruthy();
	});

	it.each([
		[true, "app:adventure.alteration.inCity"],
		[false, "app:adventure.travel.heading"]
	])("tells where the player is while an alteration holds them back (in a city: %s)", async (isInCity, caption) => {
		mockReport({
			...report(), effect: "occupied", effectDuration: 30 * 60_000, effectEndTime: Date.now() + 30 * 60_000, isInCity
		});

		await render(<Adventure />);

		expect(screen.getByText(caption)).toBeTruthy();
	});

	it("greys the report until the stop, without repeating the countdown under it", async () => {
		mockReport({
			...report(), tokens: undefined
		});

		await render(<Adventure />);

		expect(screen.getByRole("button", { name: "app:adventure.continueReport" }).props.accessibilityState).toMatchObject({ disabled: true });
		expect(screen.queryByText("app:adventure.notReadyAt")).toBeNull();
	});

	it("resumes automatically after advancing, cancelling, or leaving the token merchant", () => {
		expect(tokenOutcomeNeedsAcknowledgement({
			kind: "used",
			packet: {
			}
		})).toBe(false);
		expect(tokenOutcomeNeedsAcknowledgement({
			kind: "useRefused", packet: {}
		})).toBe(false);
		expect(tokenOutcomeNeedsAcknowledgement({
			kind: "merchantRefused", packet: {}
		})).toBe(false);
		expect(tokenOutcomeNeedsAcknowledgement({
			kind: "bought", packet: { amount: 5 }
		})).toBe(true);
	});

	it("only reads adventure state when mounting or refreshing the query", async () => {
		const view = mockReport();
		const request = jest.spyOn(GameClient, "request").mockResolvedValue({
			kind: "answer", packet: view
		});
		await render(<Adventure />);
		expect(request).not.toHaveBeenCalled();
		const query = mockedUseGameQuery.mock.calls.find(([entity]) => entity === GAME_ENTITIES.REPORT)![1];
		await query();
		await query();
		expect(request).toHaveBeenCalledTimes(2);
		expect(request.mock.calls.every(([packet]) => packet instanceof ReportViewReq)).toBe(true);
	});

	it("executes the report only after a click and does not replay an automatic small event", async () => {
		mockReport(report(), true);
		const request = jest.spyOn(GameClient, "request").mockResolvedValueOnce({
			kind: "alternative", packetName: SmallEventResultRes.wireName, packet: new SmallEventResultRes()
		});
		await render(<Adventure />);
		expect(request).not.toHaveBeenCalled();
		await fireEvent.press(screen.getByRole("button", { name: "app:adventure.continueReport" }));
		expect(request).toHaveBeenCalledTimes(1);
		expect(request.mock.calls[0][0]).toBeInstanceOf(ReportReq);
	});

	it("renders a readable loading state", async () => {
		mockedUseGameQuery.mockReturnValue({ status: "loading" });

		await render(<Adventure />);

		expect(screen.getByText("app:common.loading")).toBeTruthy();
	});

	it("renders a pending action instead of an endless spinner", async () => {
		mockedUseGameQuery.mockReturnValue({ status: "loading" });
		mockedUseCollectors.mockReturnValue({
			open: [
				{
					id: "collector-1",
					endTime: Date.now() + 60_000,
					data: {
						type: "unknown", data: { serverType: "test" }
					},
					reactions: []
				}
			],
			track: jest.fn(),
			react: jest.fn(),
			isAnswerPending: jest.fn(() => false),
			answerWithoutShowing: jest.fn()
		});

		await render(<Adventure />);

		expect(screen.getByText("app:collector.pending")).toBeTruthy();
	});

	it("renders an error state instead of a blank screen", async () => {
		mockedUseGameQuery.mockReturnValue({ status: "failed" });

		await render(<Adventure />);

		expect(screen.getByText("app:common.error")).toBeTruthy();
	});

	it("renders the empty state returned by the data layer", async () => {
		mockedUseGameQuery.mockReturnValue({
			status: "empty", packetName: "ReportUnavailable"
		});

		await render(<Adventure />);

		expect(screen.getByText("app:adventure.empty")).toBeTruthy();
	});

	it("schedules the next report when the journey has another stop", () => {
		const packet = report();
		packet.nextStopTime = 1_700_000_300_000;
		packet.arriveTime = 1_700_000_600_000;

		expect(reportRefreshDelay(packet, 1_700_000_000_000)).toBe(300_000);
	});

	it("refreshes the read-only view at arrival but never loops on an already-due report", () => {
		const packet = report();
		packet.nextStopTime = 1_700_000_700_000;
		packet.arriveTime = 1_700_000_600_000;

		expect(reportRefreshDelay(packet, 1_700_000_000_000)).toBe(600_000);
		expect(reportRefreshDelay(packet, packet.arriveTime)).toBeNull();
		packet.isInCity = true;
		expect(reportRefreshDelay(packet, 1_700_000_000_000)).toBeNull();
	});

	it("counts what an alteration still holds the traveller back for in the time left", () => {
		const now = 1_700_000_000_000;
		const packet = report();
		packet.startTime = now - 60_000;
		packet.effect = "occupied";
		packet.effectDuration = 600_000;
		packet.effectEndTime = now + 540_000;
		packet.arriveTime = packet.startTime + packet.effectDuration + 3_600_000;

		expect(getTravelMetrics(packet, now)).toEqual({
			progress: 0, remainingMilliseconds: 4_140_000
		});
	});

	it("refreshes when an active alteration stops delaying the report", () => {
		const now = 1_700_000_000_000;
		const packet = report();
		packet.nextStopTime = now + 300_000;
		packet.arriveTime = now + 600_000;
		packet.effect = "occupied";
		packet.effectEndTime = now + 900_000;

		expect(reportRefreshDelay(packet, now)).toBe(900_000);
	});
});
