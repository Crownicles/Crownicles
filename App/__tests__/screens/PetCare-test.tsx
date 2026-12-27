import {
	fireEvent, render, screen, waitFor
} from "@testing-library/react-native";
import { Platform } from "react-native";
import {
	QueryClient, QueryClientProvider
} from "@tanstack/react-query";
import { PetNickname } from "@/src/components/PetNickname";
import { PetFeedCollector } from "@/src/collectors/PetFeedCollector";
import { PetSellCollector } from "@/src/collectors/PetSellCollector";
import { PetManagementCollector } from "@/src/collectors/PetManagementCollector";
import { PetSale } from "@/src/components/PetSale";
import { PetOverview } from "@/src/components/PetCare";
import { PetCaress } from "@/src/components/PetReaction";
import { PetFeedOutcome } from "@/src/collectors/PetFeedOutcome";
import { GuildShelter } from "@/src/components/PetManagement";
import {
	PET_DANCES, caressDance, caressFrames, feastDance, feastFrames
} from "@/src/display/PetDance";
import { PET_PATIENCE } from "@/src/store/usePetPatience";
import {
	GAME_ENTITIES, gameKey
} from "@/src/store/GameEntities";
import {
	PET_FEED_ERRORS, PET_FEED_RESULTS
} from "ws-packets/src/objects/PetFood";
import {
	PetSellReq, PetSellToPlayerReq,
	PetFreeReq
} from "ws-packets/src/fromClient/PetManagementReq";
import { PlayerSearchReq } from "ws-packets/src/fromClient/PlayerSearchReq";
import { PlayerSearchRes } from "ws-packets/src/fromServer/common/PlayerSearchRes";
import { fakeGameRules } from "@/src/testing/fakeGameRules";
import { loadGameRules } from "@/src/rules/GameRules";
import { ShelterReleaseTerms } from "ws-packets/src/objects/PetManagement";
import { GuildShelterRes } from "ws-packets/src/fromServer/pet/PetManagementRes";
import { PetExpeditionReq } from "ws-packets/src/fromClient/PetExpeditionReq";
import { PetRes } from "ws-packets/src/fromServer/pet/PetRes";
import { ProfileRes } from "ws-packets/src/fromServer/profile/ProfileRes";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	PetCaressReq, PetNickReq
} from "ws-packets/src/fromClient/PetCareReq";
import {
	PetCaressRes, PetNickRes
} from "ws-packets/src/fromServer/pet/PetCareRes";
import { GameClient } from "@/src/networking/GameClient";

const mockAnswerWithoutShowing = jest.fn();
const mockTrack = jest.fn();
jest.mock("expo-router", () => ({ useFocusEffect: jest.fn() }));
jest.mock("@/src/networking/GameClient", () => ({ GameClient: { request: jest.fn() } }));
jest.mock("@/src/collectors/CollectorsContext", () => ({ useCollectors: () => ({
	track: mockTrack, answerWithoutShowing: mockAnswerWithoutShowing
}) }));
jest.mock("@/src/AppIcons", () => ({ AppIcons: {
	getIcon: (): string => "", getIconOrNull: (): null => null
} }));
jest.mock("@/src/translations/i18n", () => ({ i18n: {
	t: (key: string, options?: { pet?: string }): string => key === "app:pet.management.freePet" ? `${key} ${options?.pet}` : key,
	tArray: (key: string, options?: { petName?: string }): string[] => [`${key}:${options?.petName}`]
} }));

const PET = {
	typeId: 1, nickname: "Aster", rarity: 1, sex: "m" as const, loveLevel: 3, force: 10, feedDelay: 2, iridescent: false
};
const BOARDER = {
	typeId: 8, nickname: null, rarity: 2, sex: "f" as const, loveLevel: 1, force: 20, feedDelay: 2, iridescent: false
};
const NO_EFFECT = {
	effect: "none", healed: false, timeLeft: 0, hasTimeDisplay: false
};

/** The overview also reads the player's alteration; it is served from the cache so only the pet's own requests reach the server. */
async function renderOverview(pet: Partial<PetRes>, effect = NO_EFFECT): Promise<jest.Mock> {
	const onPage = jest.fn();
	const client = new QueryClient({ defaultOptions: { queries: {
		retry: false, gcTime: Infinity, staleTime: Infinity
	} } });
	client.setQueryData(gameKey(GAME_ENTITIES.PROFILE), {
		kind: "answer", packet: Object.assign(new ProfileRes(), { effect })
	});
	await render(<QueryClientProvider client={client}><PetOverview packet={Object.assign(new PetRes(), {
		pet: PET, hasTalisman: true
	}, pet)} onPage={onPage} /></QueryClientProvider>);
	return onPage;
}

const EXPEDITION_PET = {
	petTypeId: 1, petSex: "m"
};

function expeditionCollector(id: string, data: object, reactions: object[]): ReactionCollectorCreation {
	return Object.assign(new ReactionCollectorCreation(), {
		id, endTime: Date.now() + 60_000, data, reactions
	});
}

function expeditionBetween(startTime: number, endTime: number): NonNullable<PetRes["expeditionInProgress"]> {
	return {
		startTime, endTime, riskRate: 1, difficulty: 1, locationType: "forest" as const, mapLocationId: 3, foodConsumed: 6, riskCategory: "low"
	};
}

async function renderFeedOutcome(outcome: Parameters<typeof PetFeedOutcome>[0]["outcome"]): Promise<void> {
	const client = new QueryClient({ defaultOptions: { queries: {
		retry: false, gcTime: Infinity
	} } });
	client.setQueryData(gameKey(GAME_ENTITIES.PET), {
		kind: "answer", packet: Object.assign(new PetRes(), { pet: PET })
	});
	await render(<QueryClientProvider client={client}><PetFeedOutcome outcome={outcome} onContinue={jest.fn()} /></QueryClientProvider>);
}

describe("pet care screens", () => {
	beforeEach(() => jest.clearAllMocks());

	it.each([
		{ blocker: "noTalisman" as const },
		{ blocker: "insufficientLove" as const },
		{ blocker: "petHungry" as const },
		{ blocker: "notOnContinent" as const }
	])("refuses an expedition Core would turn down ($blocker) and says why", async ({ blocker }) => {
		await renderOverview({
			hasTalisman: blocker !== "noTalisman", expeditionBlocker: blocker
		});
		expect(screen.getByText(`app:expedition.errors.${blocker}`)).toBeTruthy();
		await fireEvent.press(screen.getByText("app:expedition.open"));
		expect(GameClient.request).not.toHaveBeenCalled();
	});

	it("keeps feeding and selling out of reach while the player is occupied, and says for how long", async () => {
		const onPage = await renderOverview({}, {
			effect: "occupied", healed: false, timeLeft: 90 * 60_000, hasTimeDisplay: true
		});
		expect(screen.getByText("app:requirements.effect")).toBeTruthy();
		await fireEvent.press(screen.getByText("app:pet.care.feedPet"));
		await fireEvent.press(screen.getByText("app:pet.care.sell"));
		expect(GameClient.request).not.toHaveBeenCalled();
		expect(onPage).not.toHaveBeenCalled();
	});

	it.each([
		{
			case: "the player has no guild", pet: PET, reason: "noGuild"
		},
		{
			case: "the pet is hostile",
			pet: {
				...PET, loveLevel: 1
			},
			reason: "feistySale"
		}
	])("keeps the sale closed and says why when $case", async ({
		pet, reason
	}) => {
		const onPage = await renderOverview({ pet });
		expect(screen.getByText(`app:pet.management.errors.${reason}`)).toBeTruthy();
		await fireEvent.press(screen.getByText("app:pet.care.sell"));
		expect(onPage).not.toHaveBeenCalled();
	});

	it("frees the player's own pet from its page, never one of the shelter", async () => {
		jest.mocked(GameClient.request).mockResolvedValue({
			kind: "answer",
			packet: expeditionCollector("free", {
				type: "petFreeSelect",
				data: {
					ownPet: PET,
					shelterPets: [
						{
							petEntityId: 8, pet: BOARDER
						}
					]
				}
			}, [
				{
					type: "petFreeSelect", data: { petEntityId: 8 }
				},
				{
					type: "petFreeSelect", data: { petEntityId: 5 }
				}
			])
		});
		await renderOverview({});
		await fireEvent.press(screen.getByText("app:pet.management.freePet Aster"));
		await waitFor(() => expect(mockAnswerWithoutShowing).toHaveBeenCalledWith("free", 1));
	});

	it("never offers the shelter instead of a hostile pet its owner cannot pay to free", async () => {
		jest.mocked(GameClient.request).mockResolvedValue({
			kind: "answer",
			packet: expeditionCollector("free", {
				type: "petFreeSelect",
				data: {
					ownPet: PET,
					shelterPets: [
						{
							petEntityId: 8, pet: BOARDER
						}
					]
				}
			}, [
				{
					type: "petFreeSelect", data: { petEntityId: 8 }
				},
				{
					type: "refuse", data: {}
				}
			])
		});
		await renderOverview({});
		await fireEvent.press(screen.getByText("app:pet.management.freePet Aster"));
		await waitFor(() => expect(mockAnswerWithoutShowing).toHaveBeenCalledWith("free", 1));
		expect(await screen.findByText("app:pet.management.cannotAfford")).toBeTruthy();
	});

	it("opens the expedition once nothing keeps the pet home", async () => {
		jest.mocked(GameClient.request).mockResolvedValue({ kind: "timeout" });
		await renderOverview({});
		expect(screen.queryByTestId("pet-expedition-lock")).toBeNull();
		await fireEvent.press(screen.getByText("app:expedition.open"));
		await waitFor(() => expect(jest.mocked(GameClient.request).mock.calls[0][0]).toBeInstanceOf(PetExpeditionReq));
	});

	it("follows the expedition right on the pet page instead of the meal, with the recall under it", async () => {
		jest.mocked(GameClient.request).mockResolvedValue({ kind: "timeout" });
		const expedition = {
			startTime: Date.now(), endTime: Date.now() + 60_000, riskRate: 1, difficulty: 1, locationType: "forest" as const, mapLocationId: 3, foodConsumed: 6, riskCategory: "low"
		};
		const onPage = await renderOverview({ expeditionInProgress: expedition });
		expect(screen.getByTestId("pet-expedition-journey")).toBeTruthy();
		expect(screen.getByText("app:expedition.away.exploring")).toBeTruthy();
		expect(screen.getAllByLabelText(/^app:expedition\.remaining/)).not.toHaveLength(0);
		expect(screen.getByText("app:expedition.risk")).toBeTruthy();
		expect(screen.queryByTestId("pet-expedition-return")).toBeNull();
		expect(screen.queryByTestId("pet-standing")).toBeNull();
		expect(screen.queryByText("app:pet.care.feedPet")).toBeNull();
		expect(screen.queryByText("app:pet.care.caress")).toBeNull();
		expect(screen.queryByText("app:pet.care.sell")).toBeNull();
		expect(screen.queryByText("app:pet.management.free")).toBeNull();
		await fireEvent.press(screen.getByText("app:pet.care.rename"));
		expect(onPage).toHaveBeenCalledWith("rename");
		await fireEvent.press(screen.getByText("app:expedition.recall"));
		expect(GameClient.request).not.toHaveBeenCalled();
		expect(screen.getByText("app:expedition.recallWarning")).toBeTruthy();
		await fireEvent.press(screen.getByText("app:expedition.confirmRecall"));
		await waitFor(() => expect(jest.mocked(GameClient.request).mock.calls[0][0]).toBeInstanceOf(PetExpeditionReq));
	});

	it("recalls the pet without showing Core's question once the page confirmed it", async () => {
		const progress = expeditionCollector("progress", {
			type: "expeditionProgress",
			data: {
				pet: EXPEDITION_PET, locationType: "forest", returnTime: Date.now() + 60_000, riskCategory: "low"
			}
		}, [
			{
				type: "expeditionRecall", data: {}
			}, {
				type: "expeditionClose", data: {}
			}
		]);
		jest.mocked(GameClient.request).mockResolvedValue({
			kind: "answer", packet: progress
		});
		await renderOverview({ expeditionInProgress: expeditionBetween(Date.now(), Date.now() + 60_000) });
		await fireEvent.press(screen.getByText("app:expedition.recall"));
		await fireEvent.press(screen.getByText("app:expedition.confirmRecall"));
		await waitFor(() => expect(mockAnswerWithoutShowing).toHaveBeenCalledWith("progress", 0));
	});

	it("offers to claim the rewards once the pet is due back, and claims them without another question", async () => {
		const finished = expeditionCollector("finished", {
			type: "expeditionFinished",
			data: {
				pet: EXPEDITION_PET, locationType: "forest", riskCategory: "low"
			}
		}, [
			{
				type: "unknown", data: { serverType: "future" }
			}, {
				type: "expeditionClaim", data: {}
			}
		]);
		jest.mocked(GameClient.request).mockResolvedValue({
			kind: "answer", packet: finished
		});
		await renderOverview({ expeditionInProgress: expeditionBetween(Date.now() - 120_000, Date.now() - 1_000) });
		expect(screen.getByText("app:expedition.away.back")).toBeTruthy();
		expect(screen.getByText("app:expedition.away.findings")).toBeTruthy();
		expect(screen.getByText("app:expedition.destination")).toBeTruthy();
		expect(screen.queryByText("app:expedition.risk")).toBeNull();
		expect(screen.queryByLabelText(/^app:expedition\.remaining/)).toBeNull();
		expect(screen.queryByText("app:expedition.recall")).toBeNull();
		await fireEvent.press(screen.getByText("app:expedition.claim"));
		await waitFor(() => expect(mockAnswerWithoutShowing).toHaveBeenCalledWith("finished", 1));
	});

	it("offers a pet to the player found by name, who can still be changed", async () => {
		jest.mocked(GameClient.request).mockImplementation(packet => Promise.resolve(packet instanceof PlayerSearchReq
			? {
				kind: "answer",
				packet: Object.assign(new PlayerSearchRes(), { outcome: {
					type: "found",
					players: [
						{
							playerRef: "ref-alaric", name: "Alaric", level: 42, classId: 4
						}
					]
				} })
			}
			: {
				kind: "alternative", packetName: "PetManagementRes", packet: {}
			}) as never);
		const chooseAlaric = async (): Promise<void> => {
			await fireEvent.changeText(screen.getByLabelText("app:playerSearch.label"), "Alar");
			await waitFor(() => expect(screen.getByText("app:playerSearch.choose")).toBeTruthy());
			await fireEvent.press(screen.getByText("app:playerSearch.choose"));
		};
		await render(<PetSale pet={PET} />);
		await fireEvent.changeText(screen.getByLabelText("app:pet.sale.price"), "321");
		await fireEvent.press(screen.getByText("app:pet.sale.offer"));
		expect(GameClient.request).not.toHaveBeenCalled();
		await chooseAlaric();
		await fireEvent.press(screen.getByText("app:playerSearch.change"));
		await chooseAlaric();
		await fireEvent.press(screen.getByText("app:pet.sale.offer"));
		await waitFor(() => expect(GameClient.request).toHaveBeenCalledTimes(3));
		expect(jest.mocked(GameClient.request).mock.calls[2][0]).toEqual(Object.assign(new PetSellToPlayerReq(), {
			playerRef: "ref-alaric", price: 321
		}));
	});

	it("offers a pet to the chosen rank on a server that cannot find a player by name", async () => {
		const {
			playerSearch: _, ...olderServer
		} = fakeGameRules;
		loadGameRules(olderServer);
		jest.mocked(GameClient.request).mockResolvedValue({
			kind: "alternative", packetName: "PetManagementRes", packet: {}
		});
		await render(<PetSale pet={PET} />);
		await fireEvent.changeText(screen.getByLabelText("app:pet.sale.rank"), "12");
		await fireEvent.changeText(screen.getByLabelText("app:pet.sale.price"), "321");
		await fireEvent.press(screen.getByText("app:pet.sale.offer"));
		await waitFor(() => expect(GameClient.request).toHaveBeenCalled());
		expect(jest.mocked(GameClient.request).mock.calls[0][0]).toEqual(Object.assign(new PetSellReq(), {
			rank: 12, price: 321
		}));
		loadGameRules(fakeGameRules);
	});

	it("says a price is outside what the server accepts and keeps the offer from being sent", async () => {
		await render(<PetSale pet={PET} />);
		await fireEvent.changeText(screen.getByLabelText("app:pet.sale.price"), "50");
		expect(screen.getByText("app:inputIssues.belowMin")).toBeTruthy();
		await fireEvent.press(screen.getByText("app:pet.sale.offer"));
		expect(GameClient.request).not.toHaveBeenCalled();
	});

	it.each(["seller", "buyer"])("offers only the authenticated %s controls with original indices", async role => {
		const collector = Object.assign(new ReactionCollectorCreation(), {
			id: "sale",
			endTime: Date.now() + 60_000,
			data: {
				type: "petSell",
				data: {
					pet: PET, price: 321, role
				}
			},
			reactions: [
				{
					type: "unknown", data: { serverType: "future" }
				},
				{
					type: "accept", data: {}
				},
				{
					type: "refuse", data: {}
				}
			]
		});
		const onChoose = jest.fn();
		const client = new QueryClient({ defaultOptions: { queries: {
			retry: false, gcTime: Infinity, staleTime: Infinity
		} } });
		client.setQueryData(gameKey(GAME_ENTITIES.PROFILE), {
			kind: "answer", packet: Object.assign(new ProfileRes(), { money: 10_000 })
		});
		await render(<QueryClientProvider client={client}><PetSellCollector collector={collector} onChoose={onChoose} submitting={false} /></QueryClientProvider>);
		expect(screen.queryByLabelText("app:pet.sale.moneyLeft") !== null).toBe(role === "buyer");
		if (role === "seller") {
			expect(screen.queryByText("app:pet.sale.buy")).toBeNull();
			await fireEvent.press(screen.getByText("app:pet.sale.cancel"));
			expect(onChoose).toHaveBeenCalledWith(2);
		}
		else {
			await fireEvent.press(screen.getByText("app:pet.sale.buy"));
			expect(onChoose).toHaveBeenCalledWith(1);
		}
	});

	it("submits a nickname and reports the server validation error", async () => {
		jest.mocked(GameClient.request).mockResolvedValue({
			kind: "answer",
			packet: Object.assign(new PetNickRes(), {
				foundPet: true, nickNameIsAcceptable: false, newNickname: "Brume"
			})
		});
		const client = new QueryClient({ defaultOptions: { queries: {
			retry: false, gcTime: Infinity
		} } });
		await render(<QueryClientProvider client={client}><PetNickname pet={PET} /></QueryClientProvider>);
		await fireEvent.changeText(screen.getByLabelText("app:pet.care.newNickname"), " Brume ");
		await fireEvent.press(screen.getByText("app:pet.care.save"));
		await waitFor(() => expect(screen.getByText("app:pet.care.invalidNickname")).toBeTruthy());
		expect(GameClient.request).toHaveBeenCalledWith(expect.any(PetNickReq), expect.any(Function), expect.any(Array));
		expect(jest.mocked(GameClient.request).mock.calls[0][0]).toMatchObject({ newNickname: "Brume" });
	});

	it("says why a typed nickname is refused and keeps it from being sent", async () => {
		const client = new QueryClient({ defaultOptions: { queries: {
			retry: false, gcTime: Infinity
		} } });
		await render(<QueryClientProvider client={client}><PetNickname pet={PET} /></QueryClientProvider>);
		await fireEvent.changeText(screen.getByLabelText("app:pet.care.newNickname"), "Rex!!");
		expect(screen.getByText("app:inputIssues.doublePunctuation")).toBeTruthy();
		await fireEvent.press(screen.getByText("app:pet.care.save"));
		expect(GameClient.request).not.toHaveBeenCalled();
	});

	it("clears the nickname only after the server confirms it", async () => {
		jest.mocked(GameClient.request).mockResolvedValue({
			kind: "answer",
			packet: Object.assign(new PetNickRes(), {
				foundPet: true, nickNameIsAcceptable: true, newNickname: ""
			})
		});
		const client = new QueryClient({ defaultOptions: { queries: {
			retry: false, gcTime: Infinity
		} } });
		await render(<QueryClientProvider client={client}><PetNickname pet={PET} /></QueryClientProvider>);
		await fireEvent.press(screen.getByText("app:pet.care.clear"));
		await waitFor(() => expect(screen.getByDisplayValue("")).toBeTruthy());
		expect(screen.getByText("app:pet.care.cleared")).toBeTruthy();
	});

	it("keeps the feed confirmation's original index when unknown choices exist", async () => {
		const collector = Object.assign(new ReactionCollectorCreation(), {
			id: "feed",
			endTime: Date.now() + 60_000,
			data: {
				type: "petFeedPersonal",
				data: {
					pet: PET, food: "commonFood", price: 42
				}
			},
			reactions: [
				{
					type: "unknown", data: { serverType: "future" }
				},
				{
					type: "accept", data: {}
				},
				{
					type: "refuse", data: {}
				}
			]
		});
		const onChoose = jest.fn();
		await render(<PetFeedCollector collector={collector} onChoose={onChoose} submitting={false} />);
		await fireEvent.press(screen.getByText("app:pet.care.feed"));
		expect(onChoose).toHaveBeenCalledWith(1);
	});

	it("gives a species the same dance whatever it ate, and turns away from a meal it disliked", () => {
		expect(feastDance(PET, PET_FEED_RESULTS.HAPPY)).toBe(feastDance({
			...PET, nickname: "Autre", loveLevel: 5
		}, PET_FEED_RESULTS.VERY_VERY_HAPPY));
		expect(feastDance(PET, PET_FEED_RESULTS.DISLIKE)).toBe(PET_DANCES.HUFF);
	});

	it("answers a stroke with another move than a meal, and refuses both the same way", () => {
		expect(caressDance(PET)).toBe(caressDance({
			...PET, nickname: "Autre"
		}));
		expect(caressFrames(PET)).not.toEqual(feastFrames(PET, PET_FEED_RESULTS.HAPPY));
		expect(caressFrames(PET, true)).toEqual(feastFrames(PET, PET_FEED_RESULTS.DISLIKE));
	});

	it.each([
		{
			case: "on a stroke", hadEnough: false, hearts: true
		},
		{
			case: "once the pet has had enough", hadEnough: true, hearts: false
		}
	])("floats hearts $case", async scenario => {
		await render(<PetCaress pet={PET} size={40} strokes={1} hadEnough={scenario.hadEnough} />);
		expect(screen.queryByTestId("pet-motes", { includeHiddenElements: true }) !== null).toBe(scenario.hearts);
	});

	it.each([
		{
			case: "by its nickname", nickname: "Aster", named: "Aster"
		},
		{
			case: "as your pet when it has no nickname", nickname: "", named: "commands:pet.defaultPetName"
		}
	])("answers a caress with the pet's reaction, in Discord's words, naming it $case", async ({
		nickname, named
	}) => {
		jest.mocked(GameClient.request).mockImplementation(request => Promise.resolve(request instanceof PetCaressReq
			? {
				kind: "answer", packet: new PetCaressRes()
			}
			: {
				kind: "answer", packet: Object.assign(new ProfileRes(), { effect: NO_EFFECT })
			}));
		await renderOverview({ pet: {
			...PET, nickname
		} });
		expect(screen.queryByText(`commands:pet.petPhrases:${named}`)).toBeNull();
		await fireEvent.press(screen.getByText("app:pet.care.caress"));
		await waitFor(() => expect(screen.getByText(`commands:pet.petPhrases:${named}`)).toBeTruthy());
	});

	it("walks the pet off after one stroke too many", async () => {
		jest.mocked(GameClient.request).mockImplementation(request => Promise.resolve(request instanceof PetCaressReq
			? {
				kind: "answer", packet: new PetCaressRes()
			}
			: {
				kind: "answer", packet: Object.assign(new ProfileRes(), { effect: NO_EFFECT })
			}));
		await renderOverview({});
		for (let stroke = 0; stroke < PET_PATIENCE.STROKES; stroke++) {
			await fireEvent.press(screen.getByText("app:pet.care.caress"));
		}
		await waitFor(() => expect(screen.getByTestId("pet-caress-lock")).toBeTruthy());
		const strokesSent = jest.mocked(GameClient.request).mock.calls.length;
		await fireEvent.press(screen.getByText("app:pet.care.caress"));
		expect(jest.mocked(GameClient.request).mock.calls).toHaveLength(strokesSent);
	});

	it("dances the pet the client already knows once the meal succeeds", async () => {
		await renderFeedOutcome({
			success: true, result: PET_FEED_RESULTS.VERY_HAPPY
		});
		expect(screen.getByTestId("pet-feast", { includeHiddenElements: true })).toBeTruthy();
	});

	it("leaves a refused meal without a celebration", async () => {
		await renderFeedOutcome({
			success: false, error: PET_FEED_ERRORS.NO_MONEY
		});
		expect(screen.queryByTestId("pet-feast", { includeHiddenElements: true })).toBeNull();
		expect(screen.getByText("commands:petFeed.noMoney")).toBeTruthy();
	});

	it("shows the pet at its empty bowl, and how the storage fills up, when the guild has no food left", async () => {
		const client = new QueryClient({ defaultOptions: { queries: {
			retry: false, gcTime: Infinity
		} } });
		client.setQueryData(gameKey(GAME_ENTITIES.PET), {
			kind: "answer", packet: Object.assign(new PetRes(), { pet: PET })
		});
		await render(<QueryClientProvider client={client}><PetFeedOutcome outcome={{
			success: false, error: PET_FEED_ERRORS.EMPTY_STORAGE
		}} onContinue={jest.fn()} /></QueryClientProvider>);
		expect(screen.getByTestId("pet-empty-bowl", { includeHiddenElements: true })).toBeTruthy();
		expect(screen.getByText("app:pet.feed.empty.title")).toBeTruthy();
		expect(screen.getByText("app:pet.feed.empty.refill")).toBeTruthy();
		expect(screen.queryByText("commands:petFeed.guildStorageEmpty")).toBeNull();
	});

	it("gives the meal result a way back to the game", async () => {
		const onContinue = jest.fn();
		const client = new QueryClient({ defaultOptions: { queries: {
			retry: false, gcTime: Infinity
		} } });
		await render(<QueryClientProvider client={client}><PetFeedOutcome outcome={{
			success: true, result: PET_FEED_RESULTS.HAPPY
		}} onContinue={onContinue} /></QueryClientProvider>);
		await fireEvent.press(screen.getByText("app:pet.feed.continue"));
		expect(onContinue).toHaveBeenCalled();
	});
});

const TRANSFER = Object.assign(new ReactionCollectorCreation(), {
	id: "transfer",
	endTime: Date.now() + 60_000,
	data: {
		type: "petTransfer",
		data: {
			ownPet: PET,
			shelterPets: [
				{
					petEntityId: 4, pet: BOARDER
				}
			]
		}
	},
	reactions: [
		{
			type: "petDeposit", data: {}
		},
		{
			type: "petSwitch", data: { petEntityId: 4 }
		},
		{
			type: "refuse", data: {}
		}
	]
});

/** What the server offers to free: the player's own pet first, then the shelter. */
const RELEASE = Object.assign(new ReactionCollectorCreation(), {
	id: "release",
	endTime: Date.now() + 60_000,
	data: {
		type: "petFreeSelect",
		data: {
			ownPet: PET,
			shelterPets: [
				{
					petEntityId: 3, pet: PET
				},
				{
					petEntityId: 4, pet: BOARDER
				}
			]
		}
	},
	reactions: [
		{
			type: "petFreeSelect", data: { petEntityId: 2 }
		},
		{
			type: "petFreeSelect", data: { petEntityId: 3 }
		},
		{
			type: "petFreeSelect", data: { petEntityId: 4 }
		},
		{
			type: "refuse", data: {}
		}
	]
});

type ShelterPet = typeof PET | typeof BOARDER;

type ShelterState = {
	ownPet: ShelterPet; boarders: ShelterPet[]; releaseTerms?: ShelterReleaseTerms;
};

function shelterAnswers(client: QueryClient, state: ShelterState): void {
	client.setQueryData(gameKey(GAME_ENTITIES.SHELTER), {
		kind: "answer",
		packet: Object.assign(new GuildShelterRes(), {
			guildName: "Les Veilleurs", pets: state.boarders, maxCount: 6, releaseTerms: state.releaseTerms
		})
	});
	client.setQueryData(gameKey(GAME_ENTITIES.PET), {
		kind: "answer",
		packet: Object.assign(new PetRes(), {
			pet: state.ownPet, hasTalisman: false
		})
	});
}

/** The shelter as the server last described it; only the transfer itself reaches the server. */
async function renderShelter(state: ShelterState): Promise<QueryClient> {
	jest.mocked(GameClient.request).mockResolvedValue({
		kind: "answer", packet: TRANSFER
	});
	const client = new QueryClient({ defaultOptions: { queries: {
		retry: false, gcTime: Infinity, staleTime: Infinity
	} } });
	shelterAnswers(client, state);
	await render(<QueryClientProvider client={client}><GuildShelter /></QueryClientProvider>);
	return client;
}

describe("guild shelter", () => {
	// Android reports a sheet put away as soon as it closes: the transfer it held leaves then.
	beforeEach(() => {
		jest.clearAllMocks();
		jest.replaceProperty(Platform, "OS", "android");
	});
	afterEach(() => jest.restoreAllMocks());

	it("swaps a boarder from the shelter itself, on the reaction the server attached to it", async () => {
		await renderShelter({
			ownPet: PET, boarders: [BOARDER]
		});
		await fireEvent.press(screen.getByText("models:pets:8"));
		await fireEvent.press(screen.getByText("app:pet.management.switch"));
		await waitFor(() => expect(mockAnswerWithoutShowing).toHaveBeenCalledWith("transfer", 1));
	});

	it("puts the swapped boarder away instead of offering to swap back the pet just left in its place", async () => {
		const client = await renderShelter({
			ownPet: PET, boarders: [BOARDER]
		});
		await fireEvent.press(screen.getByText("models:pets:8"));
		await fireEvent.press(screen.getByText("app:pet.management.switch"));
		await waitFor(() => expect(mockAnswerWithoutShowing).toHaveBeenCalledWith("transfer", 1));

		shelterAnswers(client, {
			ownPet: BOARDER, boarders: [PET]
		});

		// The boarder now follows the player, and the pet left behind boards in the slot it had.
		await waitFor(() => expect(screen.getAllByText(/^(Aster|models:pets:8)$/).map(node => node.props.children)).toEqual(["models:pets:8", "Aster"]));
		expect(screen.queryByTestId("shelter-boarder-0")).toBeNull();
		expect(screen.queryByText("app:pet.management.switch")).toBeNull();
	});

	it("asks the server to confirm the release of the boarder pressed, and of no other", async () => {
		await renderShelter({
			ownPet: PET, boarders: [PET, BOARDER], releaseTerms: { pets: [{ cost: 0 }, { cost: 0 }] }
		});
		jest.mocked(GameClient.request).mockResolvedValue({
			kind: "answer", packet: RELEASE
		});
		await fireEvent.press(screen.getByText("models:pets:8"));
		await fireEvent.press(screen.getByText(/^app:pet.management.freePet/));
		await waitFor(() => expect(mockAnswerWithoutShowing).toHaveBeenCalledWith("release", 2));
		expect(jest.mocked(GameClient.request).mock.calls[0][0]).toBeInstanceOf(PetFreeReq);
		expect(screen.queryByTestId("shelter-boarder-1")).toBeNull();
	});

	it("lets the player choose again when the shelter moved since it was read", async () => {
		await renderShelter({
			ownPet: PET, boarders: [BOARDER]
		});
		jest.mocked(GameClient.request).mockResolvedValue({
			kind: "answer", packet: RELEASE
		});
		await fireEvent.press(screen.getByText("models:pets:8"));
		await fireEvent.press(screen.getByText(/^app:pet.management.freePet/));
		await waitFor(() => expect(mockTrack).toHaveBeenCalledWith(RELEASE));
		expect(mockAnswerWithoutShowing).not.toHaveBeenCalled();
	});

	it.each([
		{
			reason: "app:pet.management.freeProbation",
			terms: {
				probationEndsAt: Date.now() + 3_600_000, cooldownEndsAt: Date.now() + 60_000, pets: [{ cost: 0 }]
			}
		},
		{
			reason: "app:pet.management.cooldown",
			terms: {
				cooldownEndsAt: Date.now() + 3_600_000,
				pets: [
					{
						cost: 500, missingMoney: 20
					}
				]
			}
		},
		{
			reason: "app:pet.management.missingMoney",
			terms: { pets: [
				{
					cost: 500, missingMoney: 20
				}
			] }
		}
	])("writes why a boarder cannot be freed before anything is pressed: $reason", async ({
		reason, terms
	}) => {
		await renderShelter({
			ownPet: PET, boarders: [BOARDER], releaseTerms: terms
		});
		await fireEvent.press(screen.getByText("models:pets:8"));
		expect(screen.getByText(reason)).toBeTruthy();
		await fireEvent.press(screen.getByText(/^app:pet.management.freePet/));
		expect(GameClient.request).not.toHaveBeenCalled();
	});

	it("names the pet, says the release is final and what it costs before confirming", async () => {
		const confirmation = (freeCost: number): ReactionCollectorCreation => Object.assign(new ReactionCollectorCreation(), {
			id: "confirm",
			endTime: Date.now() + 60_000,
			data: {
				type: "petFreeConfirm",
				data: {
					pet: {
						petTypeId: 1, petSex: "m", petNickname: "Aster"
					},
					freeCost,
					isFromShelter: true
				}
			},
			reactions: [
				{
					type: "accept", data: {}
				}, {
					type: "refuse", data: {}
				}
			]
		});
		const onChoose = jest.fn();
		const view = await render(<PetManagementCollector collector={confirmation(500)} onChoose={onChoose} submitting={false} />);
		expect(screen.getByText("app:pet.management.freePet Aster")).toBeTruthy();
		expect(screen.getByText("app:pet.management.irreversible")).toBeTruthy();
		expect(screen.getByText("500")).toBeTruthy();
		await view.rerender(<PetManagementCollector collector={confirmation(0)} onChoose={onChoose} submitting={false} />);
		expect(screen.getByText("app:city.free")).toBeTruthy();
		await fireEvent.press(screen.getByText(/app:pet.management.confirmFree/));
		expect(onChoose).toHaveBeenCalledWith(0);
	});

	it("names the guild of an empty shelter, which the server answers without", async () => {
		const client = new QueryClient({ defaultOptions: { queries: {
			retry: false, gcTime: Infinity, staleTime: Infinity
		} } });
		client.setQueryData(gameKey(GAME_ENTITIES.SHELTER), {
			kind: "alternative", packetName: "GuildShelterEmptyRes"
		});
		client.setQueryData(gameKey(GAME_ENTITIES.GUILD), {
			kind: "answer", packet: { data: { name: "Les Veilleurs" } }
		});
		await render(<QueryClientProvider client={client}><GuildShelter /></QueryClientProvider>);
		expect(screen.getByText("Les Veilleurs")).toBeTruthy();
	});

	it("holds the transfer while the sheet is still leaving, so a window the server answers with is not lost behind it", async () => {
		jest.replaceProperty(Platform, "OS", "ios");
		await renderShelter({
			ownPet: PET, boarders: [BOARDER]
		});
		await fireEvent.press(screen.getByText("Aster"));
		await fireEvent.press(screen.getByText("app:pet.management.deposit"));
		expect(GameClient.request).not.toHaveBeenCalled();
	});
});
