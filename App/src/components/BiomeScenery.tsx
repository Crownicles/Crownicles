import {
	ReactNode, useId
} from "react";
import { StyleSheet } from "react-native";
import Svg, {
	ClipPath, Defs, Image, Line, Polygon, Rect
} from "react-native-svg";
import {
	EXPEDITION_LOCATION_TYPES, ExpeditionLocationType
} from "ws-packets/src/fromServer/pet/PetRes";
import cave from "@/assets/images/biomes/cave.webp";
import coast from "@/assets/images/biomes/coast.webp";
import desert from "@/assets/images/biomes/desert.webp";
import forest from "@/assets/images/biomes/forest.webp";
import mountain from "@/assets/images/biomes/mountain.webp";
import plains from "@/assets/images/biomes/plains.webp";
import ruins from "@/assets/images/biomes/ruins.webp";
import swamp from "@/assets/images/biomes/swamp.webp";
import { PALETTES } from "@/src/design/Theme";
import { useTheme } from "@/src/design/ThemeContext";
import { THEME_PREFERENCES } from "@/src/design/ThemePreference";

const BIOME_IMAGES: Record<ExpeditionLocationType, number> = {
	[EXPEDITION_LOCATION_TYPES.FOREST]: forest,
	[EXPEDITION_LOCATION_TYPES.MOUNTAIN]: mountain,
	[EXPEDITION_LOCATION_TYPES.DESERT]: desert,
	[EXPEDITION_LOCATION_TYPES.SWAMP]: swamp,
	[EXPEDITION_LOCATION_TYPES.RUINS]: ruins,
	[EXPEDITION_LOCATION_TYPES.CAVE]: cave,
	[EXPEDITION_LOCATION_TYPES.PLAINS]: plains,
	[EXPEDITION_LOCATION_TYPES.COAST]: coast
};

/** The drawing keeps the proportions of the images; a taller row crops its sides. */
const SCENE = {
	WIDTH: 84, HEIGHT: 62
} as const;

/** Where the line between two biomes meets the top and the bottom of the drawing. */
const SPLIT = {
	TOP: 52, BOTTOM: 32, LINE_WIDTH: 1.5
} as const;

const SECOND_BIOME_AREA = `${SPLIT.TOP},0 ${SCENE.WIDTH},0 ${SCENE.WIDTH},${SCENE.HEIGHT} ${SPLIT.BOTTOM},${SCENE.HEIGHT}`;
const NIGHT_SHADE_OPACITY = 0.22;

/** A newer server may name a biome this version has no image for: the choice then keeps its emoji. */
export function hasBiomeScenery(biomes: readonly string[]): biomes is readonly ExpeditionLocationType[] {
	return biomes.length > 0 && biomes.every(biome => Object.hasOwn(BIOME_IMAGES, biome));
}

/** The landscape of a place, filling its parent: two biomes share it along a diagonal, in the order received. */
export function BiomeScenery({ biomes }: { biomes: readonly ExpeditionLocationType[] }): ReactNode {
	const {
		colors, scheme
	} = useTheme();
	const clipId = useId();
	const [first, second] = biomes;
	return <Svg
		style={StyleSheet.absoluteFill}
		width="100%"
		height="100%"
		viewBox={`0 0 ${SCENE.WIDTH} ${SCENE.HEIGHT}`}
		preserveAspectRatio="xMidYMid slice"
	>
		<Image testID={`biome-${first}`} href={BIOME_IMAGES[first]} width={SCENE.WIDTH} height={SCENE.HEIGHT} preserveAspectRatio="xMidYMid slice" />
		{second
			? <>
				<Defs>
					<ClipPath id={clipId}><Polygon points={SECOND_BIOME_AREA} /></ClipPath>
				</Defs>
				<Image testID={`biome-${second}`} href={BIOME_IMAGES[second]} width={SCENE.WIDTH} height={SCENE.HEIGHT} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${clipId})`} />
				<Line testID="biome-split" x1={SPLIT.TOP} y1={0} x2={SPLIT.BOTTOM} y2={SCENE.HEIGHT} stroke={PALETTES[THEME_PREFERENCES.LIGHT].paper} strokeWidth={SPLIT.LINE_WIDTH} />
			</>
			: null}
		{scheme === THEME_PREFERENCES.DARK
			? <Rect testID="biome-night" width={SCENE.WIDTH} height={SCENE.HEIGHT} fill={colors.shadow} opacity={NIGHT_SHADE_OPACITY} />
			: null}
	</Svg>;
}
