import { ReactNode } from "react";
import {
	Text, TextInput, TextInputProps, View
} from "react-native";
import { Theme } from "@/src/design/Theme";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";
import {
	HINT_TONES, Lock, LockHint
} from "@/src/design/Sections";
import { Search } from "@/src/design/FightIcons";
import { useRevealOnFocus } from "@/src/design/KeyboardAvoidance";

type TextFieldProps = Pick<TextInputProps,
	"value" | "onChangeText" | "keyboardType" | "multiline" | "editable" | "autoFocus" | "onSubmitEditing" | "submitBehavior"
	| "secureTextEntry" | "autoCapitalize" | "autoComplete" | "autoCorrect" | "textContentType" | "returnKeyType" | "maxLength"
> & {
	label: string;

	/** Why what is typed cannot be sent yet, shown under the field while it lasts. */
	lock?: Lock | null;

	/** What to type, shown while the field is empty in place of the rule it does not meet yet. */
	hint?: string;

	/** Why the server turned down what was sent, shown under the field until the player edits it. */
	refusal?: string | null;
};
const SEARCH_ICON_SIZE = 18;
const useStyles = createStyles(colors => ({
	root: {
		gap: Theme.spacing.sm, marginVertical: Theme.spacing.md
	},
	label: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.body, color: colors.ink
	},
	input: {
		minHeight: 44,
		minWidth: 0,
		padding: Theme.spacing.md,
		borderWidth: 1,
		borderColor: colors.line,
		borderRadius: Theme.radius,
		backgroundColor: colors.paper,
		color: colors.ink,
		fontFamily: Theme.fonts.regular,
		fontSize: Theme.fontSize.body
	},
	inputRefused: { borderColor: colors.red },
	paragraph: {
		minHeight: 96, textAlignVertical: "top"
	},
	search: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.sm, paddingHorizontal: Theme.spacing.md, borderWidth: 1, borderColor: colors.line, borderRadius: Theme.radius, backgroundColor: colors.paper
	},
	searchInput: {
		flex: 1, minWidth: 0, minHeight: 44, paddingVertical: Theme.spacing.sm, color: colors.ink, fontFamily: Theme.fonts.regular, fontSize: Theme.fontSize.body
	}
}));

export function TextField({
	label, hint, lock, refusal, ...props
}: TextFieldProps): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const {
		inputRef, rootRef, onFocus
	} = useRevealOnFocus();
	const typed = Boolean(props.value);
	const issue = lock ?? (refusal ? { reason: refusal } : null);

	// An empty field is not wrong yet: its rule stays a quiet hint until something is typed.
	const shown = hint && !typed ? { reason: hint } : issue;
	const refused = shown !== null && typed;
	return <View ref={rootRef} style={styles.root}>
		<Text style={styles.label}>{label}</Text>
		{/* Android draws the caret and its handles in its own teal when they are not given a colour. */}
		<TextInput
			{...props}
			ref={inputRef}
			onFocus={onFocus}
			accessibilityLabel={label}
			cursorColor={colors.goldInk}
			selectionHandleColor={colors.goldInk}
			style={[
				styles.input,
				refused && styles.inputRefused,
				props.multiline && styles.paragraph
			]}
		/>
		{shown ? <LockHint lock={shown} tone={refused ? HINT_TONES.REFUSAL : HINT_TONES.HINT} /> : null}
	</View>;
}

/** A search over a list: its magnifier says what it is for, and its name shows inside while nothing is typed. */
export function SearchField({
	label, ...props
}: Pick<TextInputProps, "value" | "onChangeText" | "maxLength" | "onSubmitEditing"> & { label: string }): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	return <View style={styles.search}>
		<Search size={SEARCH_ICON_SIZE} color={colors.muted} />
		<TextInput
			{...props}
			accessibilityLabel={label}
			placeholder={label}
			placeholderTextColor={colors.muted}
			autoCapitalize="none"
			autoCorrect={false}
			autoComplete="off"
			returnKeyType="search"
			clearButtonMode="while-editing"
			cursorColor={colors.goldInk}
			selectionHandleColor={colors.goldInk}
			style={styles.searchInput}
		/>
	</View>;
}
