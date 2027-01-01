import {
	act, fireEvent, render, screen
} from "@testing-library/react-native";
import {
	QueryClient, QueryClientProvider
} from "@tanstack/react-query";
import { FromServerPacket } from "ws-packets/src/fromServer/FromServerPacket";
import { GuildCommandRes } from "ws-packets/src/fromServer/guild/GuildRes";
import { DailyBonusRes } from "ws-packets/src/fromServer/inventory/DailyBonusRes";
import { ItemNature } from "ws-packets/src/objects/ItemNature";
import { PlayerUtilityRes } from "ws-packets/src/fromServer/common/PlayerUtilityRes";
import { OpenCollectors } from "@/src/collectors/OpenCollectors";
import { ItemFoundRes } from "ws-packets/src/fromServer/inventory/ItemFoundRes";
import { PetManagementRes } from "ws-packets/src/fromServer/pet/PetManagementRes";
import {
	GAME_ENTITIES, gameKey
} from "@/src/store/GameEntities";
import { foundItemStore } from "@/src/store/FoundItemStore";
import { WebSocketClient } from "@/src/networking/WebSocketClient";

jest.mock("@/src/collectors/CollectorsContext", () => ({ useCollectors: () => ({
	open: [], react: jest.fn(), isAnswerPending: (): boolean => false
}) }));
jest.mock("@/src/AppIcons", () => ({ AppIcons: {
	getIcon: (): string => "", getIconOrNull: (): null => null
} }));
jest.mock("@/src/translations/i18n", () => ({ i18n: { t: (key: string): string => key } }));

async function receive(packet: FromServerPacket, wireName: string): Promise<void> {
	await act(async () => {
		Reflect.get(WebSocketClient.getInstance(), "pushedPacketRegistry").dispatch(wireName, packet);
	});
}

async function wait(milliseconds: number): Promise<void> {
	await act(async () => {
		await jest.advanceTimersByTimeAsync(milliseconds);
	});
}

const DAILY_BONUS = "app:dailyBonus.received";
const GUILD_BONUS = "app:guild.daily";

function receiveDailyBonus(): Promise<void> {
	return receive(Object.assign(new DailyBonusRes(), {
		itemNature: ItemNature.HEALTH, value: 6
	}), DailyBonusRes.wireName);
}

function receiveGuildBonus(): Promise<void> {
	return receive(Object.assign(new GuildCommandRes(), { outcome: {
		type: "daily",
		reward: {
			guildName: "Aurore", personalXp: 40
		}
	} }), GuildCommandRes.wireName);
}

describe("results read one after the other", () => {
	let client: QueryClient;
	beforeEach(async () => {
		jest.useFakeTimers();
		foundItemStore.reset();
		client = new QueryClient();
		client.setQueryData(gameKey(GAME_ENTITIES.SHELTER), {});
		await render(<QueryClientProvider client={client}><OpenCollectors /></QueryClientProvider>);
	});
	afterEach(() => jest.useRealTimers());

	it("does not bring back a message the player saw before a sheet covered it (#5270)", async () => {
		await receiveDailyBonus();
		await wait(1_500);
		expect(screen.getByText(DAILY_BONUS)).toBeTruthy();
		await receiveGuildBonus();
		expect(screen.getByText(GUILD_BONUS)).toBeTruthy();
		expect(screen.queryByText(DAILY_BONUS)).toBeNull();
		await fireEvent.press(screen.getByText("app:common.continue"));
		await wait(500);
		expect(screen.queryByText(GUILD_BONUS)).toBeNull();
		expect(screen.queryByText(DAILY_BONUS)).toBeNull();
	});

	it("brings back a message covered before the player could read it", async () => {
		await receiveDailyBonus();
		await wait(100);
		await receiveGuildBonus();
		await fireEvent.press(screen.getByText("app:common.continue"));
		await wait(500);
		expect(screen.getByText(DAILY_BONUS)).toBeTruthy();
	});

	it("keeps a window open until it is closed, whatever arrives meanwhile", async () => {
		await receiveGuildBonus();
		await receive(Object.assign(new PlayerUtilityRes(), { outcome: {
			type: "unlocked", playerName: "Alaric"
		} }), PlayerUtilityRes.wireName);
		await wait(500);
		expect(screen.getByText(GUILD_BONUS)).toBeTruthy();
		await fireEvent.press(screen.getByText("app:common.continue"));
		await wait(500);
		expect(screen.getByText("app:utilities.result")).toBeTruthy();
	});

	it("does not take away the window that replaces a message of the same kind", async () => {
		await receive(Object.assign(new GuildCommandRes(), { outcome: { type: "descriptionUpdated" } }), GuildCommandRes.wireName);
		await wait(1_500);
		expect(screen.getByText("app:guild.descriptionUpdated")).toBeTruthy();
		await receiveGuildBonus();
		await wait(500);
		expect(screen.getByText(GUILD_BONUS)).toBeTruthy();
	});

	it("reads the shelter again once a boarder was freed, wherever it is shown", async () => {
		await receive(Object.assign(new PetManagementRes(), { outcome: {
			type: "freed",
			freeCost: 0,
			luckyMeat: false,
			isFromShelter: true,
			pet: {
				petTypeId: 1, petSex: "m"
			}
		} }), PetManagementRes.wireName);
		expect(client.getQueryState(gameKey(GAME_ENTITIES.SHELTER))?.isInvalidated).toBe(true);
	});

	it.each([
		{
			who: "the other player", byOtherPlayer: true, told: 1
		},
		{
			who: "the reader", byOtherPlayer: undefined, told: 0
		}
	])("explains a sale which ended without the reader, when $who ended it", async ({
		byOtherPlayer, told
	}) => {
		await receive(Object.assign(new PetManagementRes(), { outcome: {
			type: "error", error: "cancelled", ...byOtherPlayer ? { byOtherPlayer } : {}
		} }), PetManagementRes.wireName);
		expect(screen.queryAllByText("app:pet.sale.cancelledByOther")).toHaveLength(told);
		expect(screen.queryByText("app:pet.management.errors.cancelled")).toBeNull();
	});

	it.each([
		{
			reader: "the player who turned it down", isSelf: true, told: 0
		},
		{
			reader: "the guild", isSelf: undefined, told: 1
		}
	])("tells a refused invitation only to those who wait for the answer, read by $reader", async ({
		isSelf, told
	}) => {
		await receive(Object.assign(new GuildCommandRes(), { outcome: {
			type: "memberAction", action: "refused", memberName: "Brume", ...isSelf ? { isSelf } : {}
		} }), GuildCommandRes.wireName);
		expect(screen.queryAllByText("app:guild.memberResults.notJoining")).toHaveLength(told);
	});

	it("tells two items found in a row, each once", async () => {
		const find = (id: number): Promise<void> => receive(Object.assign(new ItemFoundRes(), {
			kept: true,
			item: {
				id, itemCategory: 2, rarity: 1, nature: ItemNature.HEALTH, power: 20, maxPower: 20
			}
		}), ItemFoundRes.wireName);
		await find(1);
		await find(2);
		await wait(4_100);
		expect(foundItemStore.getSnapshot()).toHaveLength(1);
		await wait(4_500);
		expect(foundItemStore.getSnapshot()).toHaveLength(0);
	});
});
