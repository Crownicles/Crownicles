import {
	render, screen
} from "@testing-library/react-native";
import {
	CITY_REACTION_KINDS, CityMobileSnapshot, ReactionCollectorReaction
} from "ws-packets/src/fromServer/collectors";
import {
	cityRowConfirm, cityRowDetails
} from "@/src/collectors/CityRowExtras";

const notary = { home: { manage: {
	currentMoney: 99_999, upgradePrice: 19_800, upgradeChanges: ["chest", "betterBed"]
} } } as CityMobileSnapshot;

function details(type: string): ReturnType<typeof cityRowDetails> {
	return cityRowDetails({
		type, data: {}
	} as ReactionCollectorReaction, notary);
}

describe("home upgrade details", () => {
	it("list every advantage of the upgrade before confirming", async () => {
		await render(<>{details(CITY_REACTION_KINDS.UPGRADE_HOME)}</>);
		expect(screen.getAllByTestId("benefit")).toHaveLength(2);
		expect(screen.getByText("Un coffre")).toBeTruthy();
		expect(screen.getByText("Un meilleur lit")).toBeTruthy();
	});

	it("stay out of the other notary rows", () => {
		expect(details(CITY_REACTION_KINDS.MOVE_HOME)).toBeNull();
	});
});

describe("guild domain details", () => {
	it("tell what the treasury pays before the domain moves", async () => {
		const snapshot = { guildDomainNotary: {
			hasDomain: true, cost: 5_000, treasury: 12_345, canAfford: true
		} } as CityMobileSnapshot;
		await render(<>{cityRowDetails({
			type: CITY_REACTION_KINDS.GUILD_DOMAIN_NOTARY, data: {}
		} as ReactionCollectorReaction, snapshot)}</>);
		expect(screen.getByText(/5\s?000/)).toBeTruthy();
		expect(screen.getByText(/12\s?345/)).toBeTruthy();
	});

	it("tell what moving a first, free domain will cost later", async () => {
		const snapshot = { guildDomainNotary: {
			hasDomain: false, cost: 0, treasury: 10, canAfford: true, relocationCost: 100_000
		} } as CityMobileSnapshot;
		await render(<>{cityRowDetails({
			type: CITY_REACTION_KINDS.GUILD_DOMAIN_NOTARY, data: {}
		} as ReactionCollectorReaction, snapshot)}</>);
		expect(screen.getByText(/100\s?000/)).toBeTruthy();
	});
});

describe("moving home", () => {
	it("tells the apartment of the new city will be let from now on", async () => {
		await render(<>{cityRowDetails({
			type: CITY_REACTION_KINDS.MOVE_HOME, data: {}
		} as ReactionCollectorReaction, { home: { owned: { isApartment: true } } } as CityMobileSnapshot)}</>);
		expect(screen.getByText(/sera loué : il vous rapportera chaque jour/u)).toBeTruthy();
		expect(screen.queryByText(/ne sera plus loué/u)).toBeNull();
	});

	const move = (accumulatedRent: number): ReturnType<typeof cityRowDetails> => cityRowDetails({
		type: CITY_REACTION_KINDS.MOVE_HOME, data: {}
	} as ReactionCollectorReaction, {
		home: { manage: {
			currentMoney: 99_999, movePrice: 8_000
		} },
		apartmentNotary: {
			ownedApartments: [
				{
					apartmentId: 1, mapLocationId: 4, accumulatedRent, isRented: true, canClaim: accumulatedRent >= 100
				}
			],
			ownedCount: 1,
			accumulatedRent
		}
	} as CityMobileSnapshot);

	it.each([
		[40, /en attente, 40 .*sera perdu/u],
		[600, /déduit du prix, à hauteur de 600 /u]
	])("tells the apartment left behind is let no more, and what becomes of its %s of rent", async (rent, fate) => {
		await render(<>{move(rent)}</>);
		expect(screen.getByText(/ne sera plus loué/u)).toBeTruthy();
		expect(screen.getByText(fate)).toBeTruthy();
	});
});

describe("disenchanting", () => {
	it("says the enchantment is lost for good on the button", () => {
		expect(cityRowConfirm({
			type: CITY_REACTION_KINDS.ENCHANTER_DISENCHANT, data: {}
		} as ReactionCollectorReaction, undefined)?.hint?.reason).toMatch(/définitif/u);
	});
});

describe("apartment details", () => {
	const buy = {
		type: CITY_REACTION_KINDS.APARTMENT_BUY, data: {}
	} as ReactionCollectorReaction;
	const forSale = {
		price: 12_000, canAfford: true
	};

	it("shows a rent and when it pays back, where the home stands", async () => {
		const homeCity = {
			home: { owned: { level: 3 } },
			apartmentNotary: {
				forSale, ownedApartments: [], ownedCount: 0, accumulatedRent: 0
			}
		} as unknown as CityMobileSnapshot;
		await render(<>{cityRowDetails(buy, homeCity)}</>);
		expect(screen.getByText(/Une rente de/)).toBeTruthy();
		expect(screen.getByText("Remboursé en 57 jours")).toBeTruthy();
		expect(screen.queryByText("Le coffre de votre maison")).toBeNull();
	});

	it("shows the home's services elsewhere, with the bed capped and the kitchen only when the home has one", async () => {
		const otherCity = {
			home: { elsewhere: {
				mapLocationId: 23, level: 1, hasCooking: false
			} },
			apartmentNotary: {
				forSale, ownedApartments: [], ownedCount: 0, accumulatedRent: 0
			}
		} as CityMobileSnapshot;
		await render(<>{cityRowDetails(buy, otherCity)}</>);
		expect(screen.getByText("Le coffre de votre maison")).toBeTruthy();
		expect(screen.queryByText("Votre fourneau")).toBeNull();
		expect(screen.getByText("Aussi reposant que celui d'une maison de niveau 1 au plus")).toBeTruthy();
		expect(screen.getByText("Une rente si vous emménagez ici")).toBeTruthy();
	});
});
