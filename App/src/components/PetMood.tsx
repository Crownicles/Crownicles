import {
	ReactNode, useState
} from "react";
import {
	Pressable, StyleProp, Text, View, ViewStyle
} from "react-native";
import { OwnedPet } from "ws-packets/src/objects/OwnedPet";
import { AppIcons } from "@/src/AppIcons";
import {
	FAREWELL_TONES, FarewellTip, FarewellTips
} from "@/src/design/Farewell";
import {
	HeartPulse, Stethoscope, TrendingDown, TrendingUp
} from "@/src/design/FightIcons";
import { useLargeText } from "@/src/design/useLargeText";
import { QuestionSheet } from "@/src/design/Sections";
import {
	PaletteColor, Theme
} from "@/src/design/Theme";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { splitLeadingEmoji } from "@/src/design/TwemojiText";
import {
	petMood, petName
} from "@/src/display/PetDisplay";
import { i18n } from "@/src/translations/i18n";

/** The moral ladder Core walks a pet up, from feisty to trained. */
const MOOD_STEPS = [
	1,
	2,
	3,
	4,
	5
] as const;
const FACE_SIZE = 22;

/** How each rung reads at a glance, from a hostile pet to a devoted one. */
const MOOD_TONES: Record<number, {
	ink: PaletteColor; wash: PaletteColor;
}> = {
	1: {
		ink: "redInk", wash: "redWash"
	},
	2: {
		ink: "redInk", wash: "redWash"
	},
	3: {
		ink: "goldInk", wash: "goldWash"
	},
	4: {
		ink: "greenInk", wash: "greenWash"
	},
	5: {
		ink: "greenInk", wash: "greenWash"
	}
};

const useStyles = createStyles(() => ({
	ladder: {
		flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", rowGap: Theme.spacing.sm, minHeight: Theme.dimensions.compactRowMinHeight
	},
	pressed: { opacity: 0.6 },
	face: {
		paddingHorizontal: Theme.spacing.sm, opacity: 0.35
	},
	current: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.sm, paddingHorizontal: Theme.spacing.md, paddingVertical: Theme.spacing.sm, borderRadius: 999
	},

	/** In a very large text, the word takes the line under the faces. */
	below: {
		width: "100%", justifyContent: "center"
	},
	word: {
		flexShrink: 1, fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.rowTitle
	}
}));

/** The word of the mood without the face Discord puts before it: the face is drawn apart. */
function moodWord(pet: OwnedPet): string {
	return splitLeadingEmoji(petMood(pet)).text;
}

function CurrentMood({
	pet, face, style
}: {
	pet: OwnedPet; face: string; style?: StyleProp<ViewStyle>;
}): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const tone = MOOD_TONES[pet.loveLevel] ?? MOOD_TONES[MOOD_STEPS.length];
	return <View style={[
		styles.current,
		{ backgroundColor: colors[tone.wash] },
		style
	]}>
		<TwemojiIcon emoji={face} size={FACE_SIZE} />
		<Text style={[styles.word, { color: colors[tone.ink] }]}>{moodWord(pet)}</Text>
	</View>;
}

function moodTips(): FarewellTip[] {
	return [
		{
			icon: TrendingUp, text: i18n.t("app:pet.mood.rises"), tone: FAREWELL_TONES.GAIN
		},
		{
			icon: TrendingDown, text: i18n.t("app:pet.mood.falls"), tone: FAREWELL_TONES.LOSS
		},
		{
			icon: HeartPulse, text: i18n.t("app:pet.mood.helps"), tone: FAREWELL_TONES.GAIN
		},
		{
			icon: Stethoscope, text: i18n.t("app:pet.mood.diet"), tone: FAREWELL_TONES.GAIN
		}
	];
}

/** What the mood is for, and what moves it. */
function PetMoodSheet({
	pet, onClose
}: {
	pet: OwnedPet; onClose: () => void;
}): ReactNode {
	return <QuestionSheet caption={i18n.t("app:pet.mood.of", { pet: petName(pet) })} title={moodWord(pet)} onClose={onClose} testID="pet-mood-sheet">
		<FarewellTips tips={moodTips()} />
	</QuestionSheet>;
}

/** The five moods of Discord in a row: the one of the pet stands out with its word, between where it comes from and where it may go. */
export function PetMood({ pet }: { pet: OwnedPet }): ReactNode {
	const styles = useStyles();
	const largeText = useLargeText();
	const [explained, setExplained] = useState(false);
	const face = (step: number): string => AppIcons.getIcon(`loveLevels.${step - 1}`);
	const current = (style?: StyleProp<ViewStyle>): ReactNode => <CurrentMood key={pet.loveLevel} pet={pet} face={face(pet.loveLevel)} style={style} />;
	return <>
		<Pressable
			accessibilityRole="button"
			accessibilityLabel={i18n.t("app:pet.mood.title")}
			accessibilityValue={{ text: i18n.t("app:pet.mood.spoken", {
				mood: moodWord(pet), level: pet.loveLevel, max: MOOD_STEPS.length
			}) }}
			onPress={(): void => setExplained(true)}
			style={({ pressed }) => [styles.ladder, pressed && styles.pressed]}
			testID="pet-mood"
		>
			{MOOD_STEPS.map(step => step === pet.loveLevel && !largeText
				? current()
				: <View key={step} style={styles.face}><TwemojiIcon emoji={face(step)} size={FACE_SIZE} /></View>)}
			{largeText ? current(styles.below) : null}
		</Pressable>
		{explained ? <PetMoodSheet pet={pet} onClose={(): void => setExplained(false)} /> : null}
	</>;
}
