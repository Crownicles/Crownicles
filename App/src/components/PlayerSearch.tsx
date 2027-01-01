import { ReactNode } from "react";
import { View } from "react-native";
import {
	FoundPlayer, PlayerSearchPurpose
} from "ws-packets/src/objects/PlayerSearch";
import {
	PlayerSearchState, usePlayerSearch
} from "@/src/store/usePlayerSearch";
import {
	Button, ButtonRow, EmptyState, Note
} from "@/src/design/Primitives";
import {
	EntryHeading, ExpandableList, Refusal
} from "@/src/design/Sections";
import { TextField } from "@/src/design/Inputs";
import { FormBlock } from "@/src/design/KeyboardAvoidance";
import { UserRound } from "@/src/design/FightIcons";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { useLargeText } from "@/src/design/useLargeText";
import { Theme } from "@/src/design/Theme";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";
import { AppIcons } from "@/src/AppIcons";
import { formatNumber } from "@/src/display/Amounts";
import { i18n } from "@/src/translations/i18n";

/** The longest name an account can bear. */
export const MAX_NAME_LENGTH = 32;

const EMBLEM_SIZE = 26;

const useStyles = createStyles(() => ({
	row: {
		minHeight: 72, flexDirection: "row", alignItems: "center", gap: Theme.spacing.md, padding: Theme.spacing.md
	},
	stacked: {
		flexDirection: "column", alignItems: "stretch"
	},
	heading: {
		flex: 1, flexDirection: "row", alignItems: "center", gap: Theme.spacing.md
	},
	stackedHeading: { flex: 0 }
}));

export function ClassEmblem({ classId }: { classId: number }): ReactNode {
	const colors = useColors();
	const icon = AppIcons.getIconOrNull(`classes.${classId}`);
	return icon ? <TwemojiIcon emoji={icon} size={EMBLEM_SIZE} /> : <UserRound size={EMBLEM_SIZE} color={colors.muted} />;
}

export function playerCaption(player: FoundPlayer): string {
	return player.obstacle
		? i18n.t(`app:playerSearch.obstacles.${player.obstacle}`)
		: i18n.t("app:playerSearch.caption", {
			class: i18n.t(`models:classes.${player.classId}`), level: formatNumber(player.level)
		});
}

/** One player and what can be done with them; the reason it cannot takes the place of their class. */
export function PlayerRow({
	player, action, primary = false, disabled, onPress
}: {
	player: FoundPlayer; action: string; primary?: boolean; disabled: boolean; onPress: () => void;
}): ReactNode {
	const styles = useStyles();
	const stacked = useLargeText();
	return <View style={[styles.row, stacked && styles.stacked]}>
		<View style={[styles.heading, stacked && styles.stackedHeading]}>
			<EntryHeading emblem={<ClassEmblem classId={player.classId} />} label={player.name} caption={playerCaption(player)} />
		</View>
		<Button
			variant={primary ? "primary" : "secondary"}
			disabled={disabled}
			accessibilityLabel={i18n.t("app:playerSearch.actionOn", {
				action, player: player.name
			})}
			onPress={onPress}
		>{action}</Button>
	</View>;
}

type PlayerChoice = {

	/** What choosing a player does, on each row's button. */
	action: string;
	pending?: boolean;
	onChoose: (player: FoundPlayer) => void;
};

/** Where a search stands, then a row per player found. */
export function PlayerResults({
	state, onRetry, row
}: {
	state: Exclude<PlayerSearchState, { status: "idle" }>; onRetry: () => void; row: (player: FoundPlayer) => ReactNode;
}): ReactNode {
	if (state.status === "failed") {
		return <>
			<Refusal>{state.message}</Refusal>
			<ButtonRow><Button onPress={onRetry}>{i18n.t("app:common.retry")}</Button></ButtonRow>
		</>;
	}
	if (state.status === "searching") {
		return <EmptyState>{i18n.t("app:playerSearch.searching")}</EmptyState>;
	}
	if (state.players.length === 0) {
		return <EmptyState>{i18n.t("app:playerSearch.noMatch")}</EmptyState>;
	}
	return <ExpandableList>{state.players.map(row)}</ExpandableList>;
}

/** Finding a player by name, wherever the game asks to point at one. */
export function PlayerSearch({
	purpose, minLength, action, pending = false, onChoose
}: PlayerChoice & {
	purpose: PlayerSearchPurpose; minLength: number;
}): ReactNode {
	const {
		text, state, type, retry
	} = usePlayerSearch(purpose, minLength);
	return <FormBlock>
		<TextField
			label={i18n.t("app:playerSearch.label")}
			value={text}
			onChangeText={type}
			maxLength={MAX_NAME_LENGTH}
			autoCapitalize="none"
			autoCorrect={false}
			autoComplete="off"
			returnKeyType="search"
			onSubmitEditing={retry}
		/>
		{state.status === "idle"
			? <Note>{i18n.t("app:playerSearch.hint", { count: minLength })}</Note>
			: <PlayerResults state={state} onRetry={retry} row={(player): ReactNode => <PlayerRow
				key={player.playerRef}
				player={player}
				action={action}
				primary
				disabled={pending || player.obstacle !== undefined}
				onPress={(): void => onChoose(player)}
			/>} />}
	</FormBlock>;
}
