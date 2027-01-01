import { Theme } from "@/src/design/Theme";
import { createStyles } from "@/src/design/ThemeContext";

export const useNavigationStyles = createStyles(colors => ({
	header: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		paddingHorizontal: Theme.spacing.lg,
		paddingBottom: Theme.spacing.md,
		backgroundColor: colors.paper,
		borderBottomWidth: 1,
		borderBottomColor: colors.line
	},

	/** Balances the settings button so the identity stays centred. */
	headerSpacer: {
		width: Theme.dimensions.touchTarget
	},
	profileHeader: {
		flexShrink: 1,
		minHeight: Theme.dimensions.touchTarget,
		flexDirection: "row",
		alignItems: "center"
	},
	profileClassIcon: {
		marginRight: Theme.spacing.sm
	},
	profileIdentity: {
		flexShrink: 1,
		alignItems: "center"
	},
	profileName: {
		fontFamily: Theme.fonts.semiBold,
		fontSize: Theme.fontSize.title,
		color: colors.ink,
		textAlign: "center"
	},
	profileLevel: {
		fontFamily: Theme.fonts.regular,
		fontSize: Theme.fontSize.caption,
		color: colors.muted,
		textAlign: "center"
	},
	settingsButton: {
		width: Theme.dimensions.touchTarget,
		height: Theme.dimensions.touchTarget,
		alignItems: "center",
		justifyContent: "center"
	}
}));
