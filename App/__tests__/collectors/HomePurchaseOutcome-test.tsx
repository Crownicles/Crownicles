import {
	fireEvent, render, screen
} from "@testing-library/react-native";
import {
	HOME_PURCHASES, HomePurchaseRes
} from "ws-packets/src/fromServer/home/HomePurchaseRes";
import { HomePurchaseOutcome } from "@/src/collectors/HomePurchaseOutcome";
import { HomePurchase } from "@/src/store/useHomePurchaseOutcome";

jest.mock("@/src/AppIcons", () => ({ AppIcons: {
	getIcon: (): string => "", getIconOrNull: (): null => null
} }));
jest.mock("@/src/translations/i18n", () => ({ i18n: { t: (key: string, options?: object): string => options ? `${key} ${JSON.stringify(options)}` : key } }));

function purchase(data: Omit<HomePurchaseRes, "wireName">, home?: HomePurchase["home"]): HomePurchase {
	return {
		packet: Object.assign(new HomePurchaseRes(), data), ...home ? { home } : {}
	};
}

describe("home purchase celebration", () => {
	it("names the level the home reached", async () => {
		await render(<HomePurchaseOutcome outcome={purchase({
			purchase: HOME_PURCHASES.UPGRADE, cost: 9000, homeLevel: 4
		})} onContinue={jest.fn()} />);
		expect(screen.getByTestId("home-purchased")).toBeTruthy();
		expect(screen.getByText("app:city.purchases.upgrade")).toBeTruthy();
		expect(screen.getByText("app:city.purchases.homeLevel {\"level\":4}")).toBeTruthy();
	});

	it("names where a new apartment stands, and lets the player move on", async () => {
		const onContinue = jest.fn();
		await render(<HomePurchaseOutcome outcome={purchase({
			purchase: HOME_PURCHASES.APARTMENT, cost: 12000, mapLocationId: 23
		})} onContinue={onContinue} />);
		expect(screen.getByText("app:city.purchases.apartment")).toBeTruthy();
		expect(screen.getByText("models:map_locations.23.name")).toBeTruthy();
		await fireEvent.press(screen.getByText("app:common.continue"));
		expect(onContinue).toHaveBeenCalled();
	});

	it("announces the apartments with a first home, when they become buyable", async () => {
		await render(<HomePurchaseOutcome outcome={purchase({
			purchase: HOME_PURCHASES.HOME, cost: 1000, homeLevel: 1
		})} onContinue={jest.fn()} />);
		expect(screen.getByText("app:city.firstHome.apartments.title")).toBeTruthy();
	});

	it("speaks of the stove again when it was promised before the purchase, and only then", async () => {
		const apartment = {
			purchase: HOME_PURCHASES.APARTMENT, cost: 12000, mapLocationId: 23, isRented: false
		};
		const view = await render(<HomePurchaseOutcome outcome={purchase(apartment, {
			mapLocationId: 4, level: 3, hasCooking: true
		})} onContinue={jest.fn()} />);
		expect(screen.getByText("app:city.apartmentBenefits.cooking.title {}")).toBeTruthy();

		for (const home of [
			{
				mapLocationId: 4, level: 1, hasCooking: false
			},
			undefined
		]) {
			await view.rerender(<HomePurchaseOutcome outcome={purchase(apartment, home)} onContinue={jest.fn()} />);
			expect(screen.queryByText("app:city.apartmentBenefits.cooking.title {}")).toBeNull();
		}
	});

	it("tells what a foothold opens, and what a let apartment earns", async () => {
		const view = await render(<HomePurchaseOutcome outcome={purchase({
			purchase: HOME_PURCHASES.APARTMENT, cost: 12000, mapLocationId: 23, isRented: false
		})} onContinue={jest.fn()} />);
		expect(screen.getByText(/app:city\.apartmentBenefits\.chest\.title/)).toBeTruthy();
		expect(screen.queryByText(/app:city\.apartmentBenefits\.rent\.title/)).toBeNull();

		await view.rerender(<HomePurchaseOutcome outcome={purchase({
			purchase: HOME_PURCHASES.APARTMENT, cost: 12000, mapLocationId: 23, isRented: true
		})} onContinue={jest.fn()} />);
		expect(screen.getByText("app:city.purchases.apartmentRented")).toBeTruthy();
		expect(screen.getByText(/app:city\.apartmentBenefits\.rent\.title/)).toBeTruthy();
		expect(screen.queryByText(/app:city\.apartmentBenefits\.chest\.title/)).toBeNull();
	});
});
