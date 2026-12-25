import { CityMobileSnapshot } from "ws-packets/src/fromServer/collectors";

export type PromisedHome = NonNullable<NonNullable<CityMobileSnapshot["home"]>["elsewhere"]>;

/** The home whose services an apartment was said to open, from the press on "buy" to the news of the purchase. */
let promised: PromisedHome | undefined;

export function rememberPromisedHome(home: PromisedHome | undefined): void {
	promised = home;
}

/** Given back once: another purchase makes its own promises. */
export function takePromisedHome(): PromisedHome | undefined {
	const home = promised;
	promised = undefined;
	return home;
}
