import type { ExpeditionLocationType } from "../constants/ExpeditionConstants";

/**
 * Terrain of a map location (forest, cave, coast...). It drives the expeditions, the material loot
 * found while travelling and the pet food, independently of the structural type of the location.
 */
export type Biome = ExpeditionLocationType;

/**
 * Scenery the texts of the small events can describe around a travelling player: the terrains crossed by the roads, plus
 * the surroundings of the cities and villages. Caves are left out: only the pets go down there, never the road.
 */
export type Scenery = Exclude<Biome, "cave"> | "settlement";
