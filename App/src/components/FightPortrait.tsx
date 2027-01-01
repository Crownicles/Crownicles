import { ReactNode } from "react";
import {
	Animated, View
} from "react-native";
import { FightFighter } from "ws-packets/src/objects/Fight";
import { OwnedPet } from "ws-packets/src/objects/OwnedPet";
import { AppIcons } from "@/src/AppIcons";
import { Swords } from "@/src/design/FightIcons";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import {
	petIcon, petName
} from "@/src/display/PetDisplay";
import { FightAnimation } from "@/src/store/useFightAnimation";
import {
	fighterMotionFrames, fighterScaleFrames, fighterTiltFrames, fighterLiftFrames, fighterTimingFrames
} from "@/src/display/FightTrajectories";
import { PORTRAIT_SIZE } from "@/src/display/FightStageLayout";
import { Theme } from "@/src/design/Theme";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";

const useStyles = createStyles(colors => ({
	portrait: {
		width: PORTRAIT_SIZE, height: PORTRAIT_SIZE, alignItems: "center", justifyContent: "center", borderRadius: Theme.radius / 2, backgroundColor: colors.paper
	},
	fallen: {
		opacity: 0.45, transform: [{ rotate: "80deg" }]
	},
	pet: {
		position: "absolute", right: -7, bottom: -5, borderRadius: 9, backgroundColor: colors.paper, padding: 2, borderWidth: 1, borderColor: colors.line
	}
}));

const FIGHTER_EMOJI_SIZE = 24;
const COMPANION_EMOJI_SIZE = 11;

export function fighterIcon(fighter: FightFighter): string | null {
	if (fighter.monsterId) {
		return AppIcons.getIconOrNull(`monsters.${fighter.monsterId}`);
	}
	return fighter.classId === undefined ? null : AppIcons.getIconOrNull(`classes.${fighter.classId}`);
}

function PortraitImage({
	fighter, pet, assistance
}: {
	fighter: FightFighter; pet?: OwnedPet; assistance?: OwnedPet;
}): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const icon = assistance ? petIcon(assistance) : fighterIcon(fighter);
	const companion = assistance ? fighterIcon(fighter) : pet ? petIcon(pet) : null;
	return <View style={[styles.portrait, fighter.stats.power <= 0 && styles.fallen]} {...assistance
		? {
			testID: "fight-active-pet", accessibilityLabel: petName(assistance)
		}
		: {}}>
		{icon ? <TwemojiIcon emoji={icon} size={FIGHTER_EMOJI_SIZE} /> : <Swords size={FIGHTER_EMOJI_SIZE} color={colors.muted} />}
		{companion ? <View style={styles.pet}><TwemojiIcon emoji={companion} size={COMPANION_EMOJI_SIZE} /></View> : null}
	</View>;
}

export function FightPortrait({
	fighter, pet, animation
}: {
	fighter: FightFighter; pet?: OwnedPet; animation: FightAnimation;
}): ReactNode {
	const side = fighter.isSelf ? "self" : "opponent";
	const {
		cue, progress, reducedMotion
	} = animation;
	const timing = fighterTimingFrames(cue, side);
	const assistance = cue?.actor === side ? cue.pet : undefined;
	return <Animated.View style={!reducedMotion && { transform: [
		{ translateX: progress.interpolate({
			inputRange: timing, outputRange: fighterMotionFrames(cue, side)
		}) },
		{ translateY: progress.interpolate({
			inputRange: timing, outputRange: fighterLiftFrames(cue, side)
		}) },
		{ scale: progress.interpolate({
			inputRange: timing, outputRange: fighterScaleFrames(cue, side)
		}) },
		{ rotate: progress.interpolate({
			inputRange: timing, outputRange: fighterTiltFrames(cue, side)
		}) }
	] }} testID={`fight-portrait-${side}`}>
		<PortraitImage fighter={fighter} pet={pet} {...assistance ? { assistance } : {}} />
	</Animated.View>;
}
