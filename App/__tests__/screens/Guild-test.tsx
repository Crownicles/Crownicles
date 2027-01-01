import {
	act, fireEvent, render, screen, waitFor, within
} from "@testing-library/react-native";
import { Platform } from "react-native";
import {
	GuildOverview, GuildCreation, GuildDeparture
} from "@/src/components/Guild";
import {
	GuildData, GuildMember, GuildMembership
} from "ws-packets/src/objects/Guild";
import { GameClient } from "@/src/networking/GameClient";
import {
	GuildCreateReq, GuildReq
} from "ws-packets/src/fromClient/GuildReq";
import { GuildCreateCollector } from "@/src/collectors/GuildCreateCollector";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	GuildInvitation, GuildInvitePlayer
} from "@/src/components/GuildMembers";
import {
	GuildInvitePlayerReq, GuildInviteReq, GuildKickReq, GuildLeaveReq
} from "ws-packets/src/fromClient/GuildManagementReq";
import { JoinBoatReq } from "ws-packets/src/fromClient/PlayerUtilityReq";
import {
	GuildDomainContent, GuildFoodShopContent
} from "@/src/components/GuildDomain";
import { GuildDomainSnapshot } from "ws-packets/src/objects/GuildDomain";
import {
	GuildDomainDepositReq, GuildDomainFoodReq, GuildDomainUpgradeReq
} from "ws-packets/src/fromClient/GuildDomainReq";
import { formatNumber } from "@/src/display/Amounts";
import {
	GuildCommandRes, GuildRes
} from "ws-packets/src/fromServer/guild/GuildRes";
import { PlayerSearchReq } from "ws-packets/src/fromClient/PlayerSearchReq";
import { PlayerSearchRes } from "ws-packets/src/fromServer/common/PlayerSearchRes";
import { fakeGameRules } from "@/src/testing/fakeGameRules";
import { loadGameRules } from "@/src/rules/GameRules";
import { ProfileRes } from "ws-packets/src/fromServer/profile/ProfileRes";
import {
	QueryClient, QueryClientProvider
} from "@tanstack/react-query";

const mockPush = jest.fn();
const mockNavigate = jest.fn();
const mockReplace = jest.fn();
jest.mock("expo-router", () => ({
	useFocusEffect: jest.fn(),
	useSegments: (): string[] => [
		"(protected)",
		"(tabs)",
		"guild"
	],
	useNavigation: (): object => ({ getState: (): object => ({
		type: "stack", index: 0, routes: [{ name: "index" }]
	}) }),
	useRouter: (): object => ({
		push: mockPush, navigate: mockNavigate, replace: mockReplace
	})
}));
jest.mock("@/src/networking/GameClient", () => ({ GameClient: { request: jest.fn() } }));
const mockTrack = jest.fn();
const mockReact = jest.fn();
let mockOpenCollectors: ReactionCollectorCreation[] = [];
jest.mock("@/src/collectors/CollectorsContext", () => ({ useCollectors: () => ({
	track: mockTrack, open: mockOpenCollectors, react: mockReact, isAnswerPending: (): boolean => false
}) }));
jest.mock("@/src/AppIcons", () => ({ AppIcons: {
	getIcon: (): string => "", getIconOrNull: (): null => null
} }));
jest.mock("@/src/translations/i18n", () => ({ i18n: { t: (key: string): string => key } }));

const DOMAIN: GuildDomainSnapshot = {
	guildName: "Aurore",
	guildLevel: 20,
	treasury: 50_000,
	playerMoney: 2000,
	isInCity: true,
	isChief: true,
	isElder: false,
	domainCityId: "test-city",
	shopLevel: 1,
	shelterLevel: 0,
	pantryLevel: 0,
	trainingGroundLevel: 0,
	recruitmentOfficeLevel: 0,
	recruitment: {
		open: false, minScore: 0
	},
	food: {
		common: 0, carnivorous: 0, herbivorous: 0, ultimate: 0
	},
	foodCaps: [
		150,
		90,
		90,
		30
	],
	foodPrices: [
		20,
		250,
		250,
		600
	],
	maxBuyableFood: [
		10,
		2,
		2,
		1
	],
	maxFoodCosts: [
		200,
		500,
		500,
		600
	],
	canUseShop: true,
	shelterPets: [],
	shelterMaxCount: 6,
	canUpgradeBuildings: {
		shop: null,
		shelter: {
			canAfford: true, meetsLevel: true, cost: 10_000, requiredGuildLevel: 15
		},
		pantry: {
			canAfford: true, meetsLevel: true, cost: 40_000, requiredGuildLevel: 15
		},
		trainingGround: {
			canAfford: false, meetsLevel: false, cost: 150_000, requiredGuildLevel: 50
		},
		recruitmentOffice: {
			canAfford: true, meetsLevel: true, cost: 10_000, requiredGuildLevel: 5
		}
	},
	canDeposit: {
		small: true, big: false, huge: false
	},
	depositOffers: [
		{
			amount: 1000, treasuryDeposited: 950, canAfford: true
		}
	],
	dailyFoodProduction: [
		0,
		0,
		0,
		0
	],
	dailyLovePoints: 0
};

const SELF: GuildMember = {
	id: 7,
	name: "Aventurier",
	isSelf: true,
	playerRef: "opaque-self",
	rank: 12,
	score: 42,
	islandStatus: {
		isOnPveIsland: false, isOnBoat: false, isPveIslandAlly: false, cannotBeJoinedOnBoat: false
	}
};
const MEMBERSHIP: GuildMembership = {
	treasury: 12_000,
	daily: {
		availableAt: 0, blockedByIsland: false
	},
	domain: {
		established: true, isInCity: true, mapLocationId: 3
	}
};

function guildData(overrides: Partial<GuildData> = {}): GuildData {
	return {
		name: "Aurore",
		chiefId: 7,
		elderId: null,
		level: 3,
		isMaxLevel: false,
		experience: {
			value: 3, max: 10
		},
		rank: {
			unranked: false, rank: 1, numberOfGuilds: 3, score: 42
		},
		members: [SELF],
		membership: MEMBERSHIP,
		...overrides
	};
}

function reimburseCollector(): ReactionCollectorCreation {
	return Object.assign(new ReactionCollectorCreation(), {
		id: "reimburse",
		endTime: Date.now() + 60_000,
		data: {
			type: "guildReimburse", data: { amount: 60 }
		},
		reactions: [
			{
				type: "accept", data: {}
			}, {
				type: "refuse", data: {}
			}
		]
	});
}

describe("guild screens", () => {
	beforeEach(() => {
		jest.clearAllMocks();
		mockOpenCollectors = [];
	});
	afterEach(() => {
		jest.restoreAllMocks();
	});
	it.each([
		{
			type: "guildLeave",
			data: {
				guildName: "Aurore", isGuildDestroyed: true
			},
			message: "app:guild.dissolveForAll"
		},
		{
			type: "guildLeave",
			data: {
				guildName: "Aurore", isGuildDestroyed: false, memberName: "Aster"
			},
			message: "app:guild.nextChief"
		},
		{
			type: "guildMemberAction",
			data: {
				guildName: "Aurore", action: "kick", memberName: "Aster"
			},
			message: "app:guild.confirmKick"
		}
	])("preserves the server warning and refusal index for $type", async scenario => {
		const collector = Object.assign(new ReactionCollectorCreation(), {
			id: scenario.type,
			endTime: Date.now() + 60_000,
			data: {
				type: scenario.type, data: scenario.data
			},
			reactions: [
				{
					type: "accept", data: {}
				}, {
					type: "refuse", data: {}
				}
			]
		});
		const choose = jest.fn();
		await render(<GuildCreateCollector collector={collector} onChoose={choose} submitting={false} />);
		expect(screen.getByText(scenario.message)).toBeTruthy();
		await fireEvent.press(screen.getByText("app:collector.refuse"));
		expect(choose).toHaveBeenCalledWith(1);
	});
	it("previews a new description and saves it through the server's accept reaction", async () => {
		const collector = Object.assign(new ReactionCollectorCreation(), {
			id: "description",
			endTime: Date.now() + 60_000,
			data: {
				type: "guildDescription", data: { description: "Marchands loyaux" }
			},
			reactions: [
				{
					type: "refuse", data: {}
				}, {
					type: "accept", data: {}
				}
			]
		});
		const choose = jest.fn();
		await render(<GuildCreateCollector collector={collector} onChoose={choose} submitting={false} />);
		expect(screen.getByText("app:guild.descriptionPreview")).toBeTruthy();
		expect(screen.getByText("Marchands loyaux")).toBeTruthy();
		await fireEvent.press(screen.getByText("app:pet.care.save"));
		expect(choose).toHaveBeenCalledWith(1);
	});
	it("offers each food in quick quantities and the amount filling the storage, and buys the one pressed", async () => {
		jest.mocked(GameClient.request).mockResolvedValue({
			kind: "alternative", packetName: "GuildDomainRes", packet: {}
		});
		await render(<GuildDomainContent domain={{
			...DOMAIN,
			maxBuyableFood: [
				42,
				2,
				0,
				1
			]
		}} />);
		await fireEvent.press(screen.getByText(/commands:report.city.guildDomain.buildings.shop/));
		expect(screen.getAllByText("app:guildDomain.buyFood")).toHaveLength(3 + 2 + 1);
		await fireEvent.press(screen.getAllByText("app:guildDomain.buyFood")[1]);
		await waitFor(() => expect(GameClient.request).toHaveBeenCalled());
		expect(jest.mocked(GameClient.request).mock.calls[0][0]).toBeInstanceOf(GuildDomainFoodReq);
		expect(jest.mocked(GameClient.request).mock.calls[0][0]).toMatchObject({
			foodType: "commonFood", amount: 10
		});
	});
	it("replaces the buttons of a full storage with the reason, before any tap", async () => {
		await render(<GuildDomainContent domain={{
			...DOMAIN,
			food: {
				...DOMAIN.food, common: 150
			},
			maxBuyableFood: [
				0,
				2,
				2,
				1
			]
		}} />);
		await fireEvent.press(screen.getByText(/commands:report.city.guildDomain.buildings.shop/));
		expect(screen.getByText("app:guildDomain.errors.storageFull")).toBeTruthy();
		expect(screen.getAllByText("app:guildDomain.buyFood")).toHaveLength(2 + 2 + 1);
	});
	it("sends a player out of every city to one, rather than calling a built shop unbuilt", async () => {
		await render(<GuildDomainContent domain={{
			...DOMAIN, isInCity: false, canUseShop: false
		}} />);
		await fireEvent.press(screen.getByText(/commands:report.city.guildDomain.buildings.shop/));
		expect(screen.getAllByText("app:guildDomain.errors.outsideCities")).toHaveLength(4);
		expect(screen.queryByText("app:guildDomain.errors.noShop")).toBeNull();
		expect(screen.queryByText("app:guildDomain.buyFood")).toBeNull();
	});
	it("says the shop is not built when the guild lost it", async () => {
		await render(<GuildFoodShopContent shop={{
			...DOMAIN, shopLevel: 0, canUseShop: false
		}} />);
		expect(screen.getAllByText("app:guildDomain.errors.noShop")).toHaveLength(4);
		expect(screen.queryByText("app:guildDomain.errors.outsideCities")).toBeNull();
	});
	it("asks for the refund in place, inside the open shop, and answers through the server's reactions", async () => {
		mockOpenCollectors = [reimburseCollector()];
		await render(<GuildDomainContent domain={DOMAIN} />);
		await fireEvent.press(screen.getByText(/commands:report.city.guildDomain.buildings.shop/));
		expect(screen.getAllByText("app:guildDomain.confirmReimburse").length).toBeGreaterThan(0);
		await fireEvent.press(screen.getAllByText("app:guildDomain.reimburseDecline").at(-1)!);
		expect(mockReact).toHaveBeenCalledWith("reimburse", 1);
	});
	it("tells the chief how to found a domain instead of listing buildings that do not exist yet", async () => {
		await render(<GuildDomainContent domain={{
			...DOMAIN, domainCityId: null
		}} />);
		expect(screen.getByText("app:guild.domainLocks.none")).toBeTruthy();
		expect(screen.queryByText("app:guildDomain.buildings")).toBeNull();
	});
	it("sells only food away from the domain, without the buildings and deposits that cannot be reached from there", async () => {
		jest.mocked(GameClient.request).mockResolvedValue({
			kind: "alternative", packetName: "GuildDomainRes", packet: {}
		});
		await render(<GuildFoodShopContent shop={{
			...DOMAIN,
			maxBuyableFood: [
				42,
				2,
				0,
				1
			]
		}} />);
		expect(screen.queryByText("app:guildDomain.buildings")).toBeNull();
		expect(screen.queryByText(/commands:report.city.guildDomain.buildings/)).toBeNull();
		expect(screen.queryByText("app:guildDomain.deposit")).toBeNull();
		expect(screen.getByText("app:city.summary.treasury")).toBeTruthy();
		expect(screen.getAllByText("app:guildDomain.buyFood")).toHaveLength(3 + 2 + 1);
		await fireEvent.press(screen.getAllByText("app:guildDomain.buyFood")[0]);
		await waitFor(() => expect(GameClient.request).toHaveBeenCalled());
		expect(jest.mocked(GameClient.request).mock.calls[0][0]).toBeInstanceOf(GuildDomainFoodReq);
	});
	it("asks for the refund right in the food shop, through the server's reactions", async () => {
		mockOpenCollectors = [reimburseCollector()];
		await render(<GuildFoodShopContent shop={DOMAIN} />);
		expect(screen.getByText("app:guildDomain.confirmReimburse")).toBeTruthy();
		await fireEvent.press(screen.getByText("app:guildDomain.reimburseDecline"));
		expect(mockReact).toHaveBeenCalledWith("reimburse", 1);
	});
	it.each([
		{
			kind: "deposit", Packet: GuildDomainDepositReq, expected: { amount: 1000 }, confirm: "app:guildDomain.confirmDeposit"
		},
		{
			kind: "upgrade",
			Packet: GuildDomainUpgradeReq,
			expected: {
				building: "pantry", expectedLevel: 0
			},
			confirm: /^app:guildDomain\.build ·/
		}
	])("unfolds the row before submitting the server $kind offer", async scenario => {
		jest.mocked(GameClient.request).mockResolvedValue({
			kind: "alternative", packetName: "GuildDomainRes", packet: {}
		});
		await render(<GuildDomainContent domain={DOMAIN} />);
		if (scenario.kind === "upgrade") {
			await fireEvent.press(screen.getByText(/commands:report.city.guildDomain.buildings.pantry/));
		}
		else { await fireEvent.press(screen.getByText("app:guildDomain.depositNet")); }
		expect(GameClient.request).not.toHaveBeenCalled();
		await fireEvent.press(screen.getByText(scenario.confirm));
		await waitFor(() => expect(GameClient.request).toHaveBeenCalled());
		expect(jest.mocked(GameClient.request).mock.calls[0][0]).toBeInstanceOf(scenario.Packet);
		expect(jest.mocked(GameClient.request).mock.calls[0][0]).toMatchObject(scenario.expected);
	});
	it("opens the search of a player from the members, for those who may invite", async () => {
		const onPage = jest.fn();
		const view = await render(<GuildOverview guild={guildData()} onPage={onPage} />);
		await fireEvent.press(screen.getByRole("button", { name: "app:guild.invite" }));
		expect(onPage).toHaveBeenCalledWith("invite");

		await view.rerender(<GuildOverview guild={guildData({
			chiefId: 99, elderId: SELF.id
		})} onPage={onPage} />);
		expect(screen.getByRole("button", { name: "app:guild.invite" })).toBeTruthy();
		await view.rerender(<GuildOverview guild={guildData({ chiefId: 99 })} onPage={onPage} />);
		expect(screen.queryByRole("button", { name: "app:guild.invite" })).toBeNull();
	});
	it("says a guild is full instead of opening the search", async () => {
		const onPage = jest.fn();
		const guild = guildData({ members: Array.from({ length: 6 }, (_, index) => ({
			...SELF, id: SELF.id + index, isSelf: index === 0
		})) });
		await render(<GuildOverview guild={guild} onPage={onPage} />);
		expect(screen.getByText("app:guild.memberErrors.full")).toBeTruthy();
		await fireEvent.press(screen.getByRole("button", { name: "app:guild.invite" }));
		expect(onPage).not.toHaveBeenCalled();
		await render(<GuildInvitation guild={guild} />);
		expect(screen.queryByLabelText("app:playerSearch.label")).toBeNull();
	});
	it.each([
		{
			case: "is ready",
			daily: {
				availableAt: 0, blockedByIsland: false
			},
			warned: true
		},
		{
			case: "is still far",
			daily: {
				availableAt: Date.now() + 3_600_000, blockedByIsland: false
			},
			warned: false
		},
		{
			case: "is held back by the island",
			daily: {
				availableAt: 0, blockedByIsland: true
			},
			warned: false
		}
	])("tells what a newcomer costs only while the guild bonus can be lost, when it $case", async ({
		daily, warned
	}) => {
		await render(<GuildInvitation guild={guildData({ membership: {
			...MEMBERSHIP, daily
		} })} />);
		expect(screen.queryAllByText("app:guild.inviteBonusReady")).toHaveLength(warned ? 1 : 0);
	});
	it("invites the player found by name through their handle", async () => {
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
			: { kind: "timeout" }) as never);
		await render(<GuildInvitation guild={guildData()} />);
		await fireEvent.changeText(screen.getByLabelText("app:playerSearch.label"), "Alar");
		await waitFor(() => expect(screen.getByText("Alaric")).toBeTruthy());
		await fireEvent.press(screen.getByText("app:guild.inviteAction"));
		await waitFor(() => expect(GameClient.request).toHaveBeenCalledTimes(2));
		expect(jest.mocked(GameClient.request).mock.calls[1][0]).toEqual(Object.assign(new GuildInvitePlayerReq(), { playerRef: "ref-alaric" }));
	});
	it("sends an invitation using the entered rank on a server that cannot find a player by name", async () => {
		const {
			playerSearch: _, ...olderServer
		} = fakeGameRules;
		loadGameRules(olderServer);
		jest.mocked(GameClient.request).mockResolvedValue({ kind: "timeout" });
		await render(<GuildInvitation guild={guildData()} />);
		loadGameRules(fakeGameRules);
		await fireEvent.changeText(screen.getByLabelText("app:guild.inviteRank"), "42");
		await fireEvent.press(screen.getByRole("button", { name: "app:guild.sendInvitation" }));
		await waitFor(() => expect(GameClient.request).toHaveBeenCalled());
		expect(jest.mocked(GameClient.request).mock.calls[0][0]).toBeInstanceOf(GuildInviteReq);
		expect(jest.mocked(GameClient.request).mock.calls[0][0]).toMatchObject({ rank: 42 });
	});
	describe("invitation from another player's profile", () => {
		const STRANGER = Object.assign(new ProfileRes(), { guild: undefined });
		async function renderInvite(guild: GuildData, profile: ProfileRes = STRANGER): Promise<void> {
			jest.mocked(GameClient.request).mockImplementation(async packet => packet instanceof GuildReq
				? {
					kind: "answer",
					packet: Object.assign(new GuildRes(), {
						foundGuild: true, data: guild
					})
				}
				: {
					kind: "answer", packet: new GuildCommandRes()
				});
			const client = new QueryClient({ defaultOptions: { queries: {
				retry: false, gcTime: Infinity
			} } });
			await render(<QueryClientProvider client={client}><GuildInvitePlayer playerRef="opaque-ref" profile={profile} /></QueryClientProvider>);
			await waitFor(() => expect(GameClient.request).toHaveBeenCalled());
		}
		it("lets a chief with room left invite the player through their handle", async () => {
			await renderInvite(guildData());
			expect(await screen.findByText("app:guild.inviteBonusReady")).toBeTruthy();
			await fireEvent.press(await screen.findByRole("button", { name: "app:guild.inviteInto" }));
			await waitFor(() => expect(GameClient.request).toHaveBeenCalledTimes(2));
			const invite = jest.mocked(GameClient.request).mock.calls[1][0];
			expect(invite).toBeInstanceOf(GuildInvitePlayerReq);
			expect(invite).toMatchObject({ playerRef: "opaque-ref" });
		});
		it.each([
			{
				name: "a plain member", guild: guildData({ chiefId: 99 })
			},
			{
				name: "a chief whose guild is full",
				guild: guildData({ members: Array.from({ length: 6 }, (_, index) => ({
					...SELF, id: 7 + index, isSelf: index === 0
				})) })
			}
		])("offers nothing to $name", async ({ guild }) => {
			await renderInvite(guild);
			expect(screen.queryByRole("button", { name: "app:guild.inviteInto" })).toBeNull();
		});
		it("says why a player who already has a guild cannot be invited", async () => {
			await renderInvite(guildData(), Object.assign(new ProfileRes(), { guild: "Crépuscule" }));
			await fireEvent.press(await screen.findByRole("button", { name: "app:guild.inviteInto" }));
			expect(screen.getByText("app:guild.memberErrors.alreadyMember")).toBeTruthy();
			expect(screen.queryByText("app:guild.inviteBonusReady")).toBeNull();
			expect(GameClient.request).toHaveBeenCalledTimes(1);
		});
	});
	it("shows the guild treasury to a plain member", async () => {
		await render(<GuildOverview guild={guildData({ chiefId: 99 })} onPage={jest.fn()} />);
		expect(screen.getByText(formatNumber(MEMBERSHIP.treasury))).toBeTruthy();
	});
	it("shows the real guild and routes to the storage", async () => {
		const onPage = jest.fn();
		await render(<GuildOverview guild={guildData({ description: "Notre guilde" })} onPage={onPage} />);
		expect(screen.getByText("Aurore")).toBeTruthy();
		expect(screen.getByText("Aventurier")).toBeTruthy();
		await fireEvent.press(screen.getByText("app:guild.pages.storage"));
		expect(onPage).toHaveBeenCalledWith("storage");
	});
	it("shows the domain to the chief alone, and the way out to the other members instead", async () => {
		const onPage = jest.fn();
		const away = {
			...MEMBERSHIP,
			domain: {
				established: true, isInCity: false, mapLocationId: 3
			}
		};
		const view = await render(<GuildOverview guild={guildData({ membership: away })} onPage={onPage} />);
		expect(screen.queryByText("app:guild.pages.leave")).toBeNull();
		await fireEvent.press(screen.getByText("app:guild.pages.domain"));
		expect(onPage).toHaveBeenCalledWith("domain");
		await view.rerender(<GuildOverview guild={guildData({
			chiefId: 99, membership: away
		})} onPage={onPage} />);
		expect(screen.queryByText("app:guild.pages.domain")).toBeNull();
		await fireEvent.press(screen.getByText("app:guild.pages.leave"));
		expect(onPage).toHaveBeenLastCalledWith("leave");
	});
	it("opens the management to the elder too, and to no other member", async () => {
		const onPage = jest.fn();
		const view = await render(<GuildOverview guild={guildData({
			chiefId: 99, elderId: SELF.id, membership: MEMBERSHIP
		})} onPage={onPage} />);
		await fireEvent.press(screen.getByText("app:guild.pages.manage"));
		expect(onPage).toHaveBeenCalledWith("manage");
		await view.rerender(<GuildOverview guild={guildData({
			chiefId: 99, elderId: null, membership: MEMBERSHIP
		})} onPage={onPage} />);
		expect(screen.queryByText("app:guild.pages.manage")).toBeNull();
	});
	it("warns before asking Core to leave, from the departure page", async () => {
		jest.mocked(GameClient.request).mockResolvedValue({ kind: "timeout" });
		await render(<GuildDeparture guild={guildData({ members: [SELF] })} />);
		expect(screen.getByText("app:guild.dissolveWarning")).toBeTruthy();
		await fireEvent.press(screen.getByText("app:guild.dissolve"));
		await waitFor(() => expect(jest.mocked(GameClient.request).mock.calls[0][0]).toBeInstanceOf(GuildLeaveReq));
	});
	it("tells a chief without an elder that the guild goes with them, and one with an elder that they only leave", async () => {
		const members = [
			SELF, {
				...SELF, id: SELF.id + 1, isSelf: false
			}
		];
		await render(<GuildDeparture guild={guildData({
			members, chiefId: SELF.id, elderId: null
		})} />);
		expect(screen.getByText("app:guild.dissolveForAll")).toBeTruthy();
		await screen.rerender(<GuildDeparture guild={guildData({
			members, chiefId: SELF.id, elderId: SELF.id + 1
		})} />);
		expect(screen.getByText("app:guild.leaveWarning")).toBeTruthy();
		expect(screen.getByText("app:guild.leave")).toBeTruthy();
	});
	it.each([
		{
			case: "the cooldown is running",
			daily: {
				availableAt: Date.now() + 3_600_000, blockedByIsland: false
			},
			lock: "app:guild.dailyLocks.cooldown"
		},
		{
			case: "a member explores the island",
			daily: {
				availableAt: 0, blockedByIsland: true
			},
			lock: "app:guild.dailyLocks.island"
		}
	])("refuses the daily reward and says why when $case", async scenario => {
		await render(<GuildOverview guild={guildData({ membership: {
			...MEMBERSHIP, daily: scenario.daily
		} })} onPage={jest.fn()} />);
		expect(screen.getByText(scenario.lock)).toBeTruthy();
		expect(within(screen.getByRole("button", { name: "app:guild.daily" })).queryByTestId("count-badge")).toBeNull();
		await fireEvent.press(screen.getByText("app:guild.daily"));
		expect(GameClient.request).not.toHaveBeenCalled();
	});
	it("claims the daily reward once it is available", async () => {
		jest.mocked(GameClient.request).mockResolvedValue({ kind: "timeout" });
		await render(<GuildOverview guild={guildData()} onPage={jest.fn()} />);
		expect(screen.queryByTestId("guild-daily-lock")).toBeNull();
		expect(within(screen.getByRole("button", { name: "app:guild.daily" })).getByTestId("count-badge")).toHaveTextContent("1");
		await fireEvent.press(screen.getByText("app:guild.daily"));
		await waitFor(() => expect(GameClient.request).toHaveBeenCalled());
	});
	it("unlocks the daily reward when its delay ends while the page remains open", async () => {
		jest.useFakeTimers();
		try {
			const daily = {
				availableAt: Date.now() + 60_000, blockedByIsland: false
			};
			await render(<GuildOverview guild={guildData({ membership: {
				...MEMBERSHIP, daily
			} })} onPage={jest.fn()} />);
			expect(screen.getByRole("button", { name: "app:guild.daily" })).toBeDisabled();
			expect(screen.getByText("app:guild.dailyLocks.cooldown")).toBeTruthy();
			expect(screen.queryByTestId("count-badge")).toBeNull();

			await act(async () => {
				await jest.advanceTimersByTimeAsync(60_000);
			});

			expect(screen.getByRole("button", { name: "app:guild.daily" })).toBeEnabled();
			expect(screen.queryByText("app:guild.dailyLocks.cooldown")).toBeNull();
			expect(within(screen.getByRole("button", { name: "app:guild.daily" })).getByTestId("count-badge")).toHaveTextContent("1");
			expect(GameClient.request).not.toHaveBeenCalled();
		}
		finally {
			jest.useRealTimers();
		}
	});
	it("removes the daily action badge when the refreshed guild reports a new cooldown", async () => {
		const view = await render(<GuildOverview guild={guildData()} onPage={jest.fn()} />);
		expect(within(screen.getByRole("button", { name: "app:guild.daily" })).getByTestId("count-badge")).toBeTruthy();

		const daily = {
			availableAt: Date.now() + 3_600_000, blockedByIsland: false
		};
		await view.rerender(<GuildOverview guild={guildData({ membership: {
			...MEMBERSHIP, daily
		} })} onPage={jest.fn()} />);
		expect(screen.getByRole("button", { name: "app:guild.daily" })).toBeDisabled();
		expect(screen.queryByTestId("count-badge")).toBeNull();
		expect(GameClient.request).not.toHaveBeenCalled();
	});
	it("sends the entered guild name without a client identity", async () => {
		jest.mocked(GameClient.request).mockResolvedValue({ kind: "timeout" });
		await render(<GuildCreation />);
		await fireEvent.changeText(screen.getByLabelText("app:guild.name"), "Aurore");
		await fireEvent.press(screen.getByText("app:guild.create"));
		await waitFor(() => expect(GameClient.request).toHaveBeenCalled());
		const request = jest.mocked(GameClient.request).mock.calls[0][0];
		expect(request).toBeInstanceOf(GuildCreateReq);
		expect(request).toMatchObject({ askedGuildName: "Aurore" });
		expect(request).not.toHaveProperty("keycloakId");
	});
	it("says why a typed guild name is refused and keeps it from being sent", async () => {
		await render(<GuildCreation />);
		await fireEvent.changeText(screen.getByLabelText("app:guild.name"), "Rois_");
		expect(screen.getByText("app:inputIssues.forbiddenCharacter")).toBeTruthy();
		await fireEvent.press(screen.getByText("app:guild.create"));
		expect(GameClient.request).not.toHaveBeenCalled();
	});
	it("shows the server's refusal in the form, until the name is changed", async () => {
		jest.mocked(GameClient.request).mockResolvedValue({
			kind: "alternative",
			packetName: GuildCommandRes.wireName,
			packet: Object.assign(new GuildCommandRes(), { outcome: {
				type: "creationStatus",
				status: {
					foundGuild: false, guildNameIsAvailable: false
				}
			} })
		});
		await render(<GuildCreation />);
		await fireEvent.changeText(screen.getByLabelText("app:guild.name"), "Aurore");
		await fireEvent.press(screen.getByText("app:guild.create"));
		await waitFor(() => expect(screen.getByText("app:guild.errors.nameTaken")).toBeTruthy());
		await fireEvent.changeText(screen.getByLabelText("app:guild.name"), "Aurores");
		expect(screen.queryByText("app:guild.errors.nameTaken")).toBeNull();
	});
	it("sends the name as the keyboard typed it, trimmed and with a straight apostrophe", async () => {
		jest.mocked(GameClient.request).mockResolvedValue({ kind: "timeout" });
		await render(<GuildCreation />);
		await fireEvent.changeText(screen.getByLabelText("app:guild.name"), "L’Ordre ");
		expect(screen.queryByText(/^app:inputIssues\./u)).toBeNull();
		await fireEvent.press(screen.getByText("app:guild.create"));
		await waitFor(() => expect(GameClient.request).toHaveBeenCalled());
		expect(jest.mocked(GameClient.request).mock.calls[0][0]).toMatchObject({ askedGuildName: "L'Ordre" });
	});
	it.each([
		{
			case: "sailing", cannotBeJoinedOnBoat: false, requested: true
		},
		{
			case: "sailing for too long", cannotBeJoinedOnBoat: true, requested: false
		}
	])("offers the crossing from a member $case", async scenario => {
		jest.replaceProperty(Platform, "OS", "android");
		const sailor: GuildMember = {
			id: 9,
			name: "Marin",
			isSelf: false,
			playerRef: "opaque-marin",
			rank: 30,
			score: 12,
			islandStatus: {
				isOnPveIsland: false, isOnBoat: true, isPveIslandAlly: false, cannotBeJoinedOnBoat: scenario.cannotBeJoinedOnBoat
			}
		};
		jest.mocked(GameClient.request).mockResolvedValue({ kind: "timeout" });
		await render(<GuildOverview guild={guildData({ members: [SELF, sailor] })} onPage={jest.fn()} />);
		await fireEvent.press(screen.getByText("Marin"));
		await fireEvent.press(screen.getByText("app:utilities.boat"));
		if (scenario.requested) {
			await waitFor(() => expect(jest.mocked(GameClient.request).mock.calls[0][0]).toBeInstanceOf(JoinBoatReq));
		}
		else { expect(GameClient.request).not.toHaveBeenCalled(); }
	});
	it("folds a member's sheet back before asking to exclude or name them, for iOS would lose the confirmation behind it (#5303)", async () => {
		const mate: GuildMember = {
			...SELF, id: 9, name: "Marin", isSelf: false, playerRef: "opaque-marin", rank: 30
		};
		const guild = guildData({
			members: [SELF, mate], chiefId: SELF.id
		});
		jest.mocked(GameClient.request).mockResolvedValue({ kind: "timeout" });
		const view = await render(<GuildOverview guild={guild} onPage={jest.fn()} />);
		await fireEvent.press(screen.getByText("Marin"));
		await fireEvent.press(screen.getByText("app:guild.memberControls.kick"));
		expect(GameClient.request).not.toHaveBeenCalled();
		await view.unmount();

		jest.replaceProperty(Platform, "OS", "android");
		await render(<GuildOverview guild={guild} onPage={jest.fn()} />);
		await fireEvent.press(screen.getByText("Marin"));
		await fireEvent.press(screen.getByText("app:guild.memberControls.kick"));
		await waitFor(() => expect(jest.mocked(GameClient.request).mock.calls[0]?.[0]).toBeInstanceOf(GuildKickReq));
		expect(screen.queryByText("app:guild.memberControls.kick")).toBeNull();
	});
	it("keeps the crossing out of a member who is not on a boat", async () => {
		await render(<GuildOverview guild={guildData()} onPage={jest.fn()} />);
		await fireEvent.press(screen.getByText("Aventurier"));
		expect(screen.queryByText("app:utilities.boat")).toBeNull();
	});
	it("opens a guildmate's profile from their sheet, and the player's own on their tab", async () => {
		const mate: GuildMember = {
			...SELF, id: 9, name: "Marin", isSelf: false, playerRef: "opaque-marin"
		};
		await render(<GuildOverview guild={guildData({ members: [SELF, mate] })} onPage={jest.fn()} />);
		await fireEvent.press(screen.getByText("Marin"));
		await fireEvent.press(screen.getByText("app:guild.openProfile"));
		expect(mockPush).toHaveBeenCalledWith({
			pathname: "/guild/player/[ref]",
			params: {
				ref: "opaque-marin", fromGuild: "Aurore"
			}
		});
		await fireEvent.press(screen.getByText("Aventurier"));
		await fireEvent.press(screen.getByText("app:guild.openProfile"));
		expect(mockNavigate).toHaveBeenCalledWith("/profile");
	});
	it("points out the members still on probation to the rest of the guild", async () => {
		const newcomer: GuildMember = {
			...SELF, id: 9, name: "Recrue", isSelf: false, playerRef: "opaque-recrue", probationEndsAt: Date.now() + 60_000
		};
		await render(<GuildOverview guild={guildData({ members: [SELF, newcomer] })} onPage={jest.fn()} />);
		expect(screen.getByText("app:guild.roles.member · app:guild.onProbation")).toBeTruthy();
		expect(screen.getAllByText(/app:guild.onProbation/u)).toHaveLength(1);
	});
	it("shows another guild read-only, where a member leads straight to their profile", async () => {
		const sailor: GuildMember = {
			id: 9,
			name: "Marin",
			isSelf: false,
			playerRef: "opaque-marin",
			rank: 30,
			score: 12,
			islandStatus: {
				isOnPveIsland: false, isOnBoat: true, isPveIslandAlly: false, cannotBeJoinedOnBoat: false
			}
		};
		const {
			membership: _ownOnly, ...foreign
		} = guildData({
			chiefId: 9, members: [sailor]
		});
		await render(<GuildOverview guild={foreign} />);
		expect(screen.queryByText(formatNumber(MEMBERSHIP.treasury))).toBeNull();
		await fireEvent.press(screen.getByText("Marin"));
		expect(mockPush).toHaveBeenCalledWith({
			pathname: "/guild/player/[ref]",
			params: {
				ref: "opaque-marin", fromGuild: "Aurore"
			}
		});
		expect(screen.queryByText("app:utilities.boat")).toBeNull();
	});
	it.each([
		{
			case: "joins it at once", blocker: undefined, requested: true
		},
		{
			case: "learns why it cannot join yet", blocker: "minScore" as const, requested: false
		}
	])("offers a recruiting guild to a player without one, who $case", async scenario => {
		jest.mocked(GameClient.request).mockResolvedValue({ kind: "timeout" });
		const {
			membership: _ownOnly, ...foreign
		} = guildData({
			chiefId: 9, members: []
		});
		const recruitment = {
			id: 3, name: "Aurore", level: 3, memberCount: 0, minScore: 500, ...scenario.blocker ? { blocker: scenario.blocker } : {}
		};
		await render(<QueryClientProvider client={new QueryClient()}><GuildOverview guild={{
			...foreign, recruitment
		}} /></QueryClientProvider>);
		await fireEvent.press(screen.getByText("app:guild.join.join"));
		if (scenario.requested) {
			await waitFor(() => expect(jest.mocked(GameClient.request).mock.calls[0][0]).toMatchObject({ guildId: 3 }));
		}
		else {
			expect(screen.getByText("app:guild.join.blockers.minScore")).toBeTruthy();
			expect(GameClient.request).not.toHaveBeenCalled();
		}
	});
});
