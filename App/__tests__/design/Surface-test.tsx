import React from "react";
import {
	StyleSheet, View
} from "react-native";
import {
	render, screen
} from "@testing-library/react-native";
import {
	ExpandableList, Figures, Standing
} from "@/src/design/Sections";
import { Screen } from "@/src/design/Primitives";
import { BottomSheet } from "@/src/design/BottomSheet";
import { TabBarSpaceProvider } from "@/src/design/TabBarSpace";
import { PALETTES } from "@/src/design/Theme";

const FIGURE = [
	{
		caption: "Score", value: "12"
	}
];

/** The horizontal padding of the row of figures, the parent of its lone caption. */
function figuresPadding(): unknown {
	return StyleSheet.flatten(screen.getByText("Score").parent?.props.style).paddingHorizontal;
}

function emblemGround(): unknown {
	return StyleSheet.flatten(screen.getByTestId("emblem").parent?.props.style).backgroundColor;
}

const standing = <Standing emblem={<View testID="emblem" />} caption="Guild" title="Les Braves" />;

describe("surfaces", () => {
	it("starts the figures of a page where its title does, and brings their margin in a card", async () => {
		const view = await render(<Screen><Figures items={FIGURE} /></Screen>);
		expect(figuresPadding()).toBeUndefined();
		await view.rerender(<Screen><ExpandableList><Figures items={FIGURE} /></ExpandableList></Screen>);
		expect(figuresPadding()).toBeGreaterThan(0);
	});

	it("sets the emblem off from whatever it is laid on", async () => {
		const view = await render(<Screen>{standing}</Screen>);
		expect(emblemGround()).toBe(PALETTES.light.paper);
		await view.rerender(<BottomSheet onClose={jest.fn()}>{standing}</BottomSheet>);
		expect(emblemGround()).toBe(PALETTES.light.wash);
	});

	it("leaves room for the tab bar only where one floats over the page", async () => {
		const footOf = (): number => {
			let node = screen.getByTestId("page").parent;
			while (node && !node.props.contentContainerStyle) {
				node = node.parent;
			}
			return StyleSheet.flatten(node?.props.contentContainerStyle).paddingBottom;
		};
		const page = <Screen><View testID="page" /></Screen>;
		const view = await render(page);
		const alone = footOf();
		await view.rerender(<TabBarSpaceProvider space={100}>{page}</TabBarSpaceProvider>);
		expect(alone).toBeLessThan(100);
		expect(footOf()).toBeGreaterThan(100);
	});
});
