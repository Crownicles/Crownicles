import { CityMobileSnapshot } from "ws-packets/src/fromServer/collectors";
import { oneTimeMemory } from "@/src/store/OneTimeMemory";

export type PromisedHome = NonNullable<NonNullable<CityMobileSnapshot["home"]>["elsewhere"]>;

/** The home whose services an apartment was said to open, from the press on "buy" to the news of the purchase. */
export const promisedHome = oneTimeMemory<PromisedHome>();
