import {
	ReactNode, useState
} from "react";
import {
	Animated, StyleSheet
} from "react-native";
import {
	FightFighter, FightIntroduction, FightStatus
} from "ws-packets/src/objects/Fight";
import { soundsOfAction } from "@/src/audio/FightSounds";
import { Sounds } from "@/src/audio/Sounds";
import { FightLogRecord } from "@/src/store/FightStore";
import { FightEffects } from "@/src/components/FightEffects";
import {
	FightFighterCard, FighterCompany
} from "@/src/components/FightFighterCard";
import { useFightAnimation } from "@/src/store/useFightAnimation";
import {
	FightSide, FightSpeed
} from "@/src/display/FightMotion";
import {
	SHAKE_LIFT, useStageShake
} from "@/src/store/useStageShake";
import { useLargeText } from "@/src/design/useLargeText";
import { fightStageLayout } from "@/src/display/FightStageLayout";

const styles = StyleSheet.create({
	stage: {
		flex: 1, minHeight: 0
	},

	/** Inside a scroller, as tall as what it holds, or as the room left. */
	stageScrolled: {
		flexGrow: 1, flexShrink: 0, flexBasis: "auto"
	}
});

/** What the introduction tells of this fighter, on whichever side of the fight they stand. */
function fighterCompany(introduction: FightIntroduction | null, fighter: FightFighter): FighterCompany {
	if (!introduction) {
		return { actions: [] };
	}
	return introduction.initiator.isSelf === fighter.isSelf
		? {
			pet: introduction.initiatorPet, affection: introduction.initiatorAffection, actions: introduction.initiatorActions
		}
		: {
			pet: introduction.opponentPet, affection: introduction.opponentAffection, actions: introduction.opponentActions
		};
}

/** The two fighters face to face, and between them whatever the battle is telling. */
export function FightStage({
	status, introduction, record, onImpact, onComplete, reducedMotion, speed, children
}: {
	status: FightStatus; introduction: FightIntroduction | null; record?: FightLogRecord; onImpact: () => void; onComplete: () => void; reducedMotion: boolean; speed: FightSpeed; children: ReactNode;
}): ReactNode {
	const large = useLargeText();
	const [size, setSize] = useState({
		width: 0, height: 0
	});
	const [cardHeights, setCardHeights] = useState<Record<FightSide, number>>({
		self: 0, opponent: 0
	});
	const measureCard = (side: FightSide) => (height: number): void => setCardHeights(heights => ({
		...heights, [side]: height
	}));
	const {
		offset, shake
	} = useStageShake();
	const hit = (): void => {
		onImpact();
		if (!record) {
			return;
		}
		soundsOfAction(record).forEach(({
			sound, volume
		}) => Sounds.play(sound, volume));
		if (!reducedMotion) {
			shake(record);
		}
	};
	const animation = useFightAnimation(record, {
		onImpact: hit, onComplete
	}, reducedMotion, speed);
	const self = status.activeFighter.isSelf ? status.activeFighter : status.defendingFighter;
	const opponent = status.activeFighter.isSelf ? status.defendingFighter : status.activeFighter;
	return <Animated.View style={[
		large ? styles.stageScrolled : styles.stage, {
			transform: [{ translateX: offset }, { translateY: Animated.multiply(offset, SHAKE_LIFT) }]
		}
	]} testID="fight-stage" onLayout={({ nativeEvent: { layout } }): void => setSize({
		width: layout.width, height: layout.height
	})}>
		<FightFighterCard fighter={opponent} {...fighterCompany(introduction, opponent)} animation={animation} onHeight={measureCard("opponent")} />
		{children}
		<FightFighterCard fighter={self} {...fighterCompany(introduction, self)} animation={animation} onHeight={measureCard("self")} />
		{animation.cue && !reducedMotion ? <FightEffects cue={animation.cue} progress={animation.progress} layout={fightStageLayout(size, cardHeights)} width={size.width} /> : null}
	</Animated.View>;
}
