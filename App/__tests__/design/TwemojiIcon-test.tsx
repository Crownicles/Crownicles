import { readFileSync } from "fs";
import { join } from "path";
import {
	act, fireEvent, render, screen
} from "@testing-library/react-native";
import { createElement } from "react";
import {
	PixelRatio, TextStyle
} from "react-native";
import {
	TwemojiIcon, twemojiAssetUrl, twemojiSource
} from "@/src/design/TwemojiIcon";
import {
	inlineEmoji, lineStart, TwemojiText
} from "@/src/design/TwemojiText";
import {
	ArrowRight, Cannon
} from "@/src/design/FightIcons";
import * as ThemeContext from "@/src/design/ThemeContext";
import { THEME_PREFERENCES } from "@/src/design/ThemePreference";

describe("action icons", () => {
	it.each([ArrowRight, Cannon])("renders light strokes directly on a native SVG", async Icon => {
		const { toJSON } = await render(createElement(Icon, {
			size: 20, color: "#ffffff"
		}));
		expect(toJSON()).toEqual(expect.objectContaining({
			props: expect.objectContaining({
				stroke: "#ffffff",
				accessible: false,
				bbWidth: 20,
				bbHeight: 20
			}),
			children: expect.arrayContaining([
				expect.objectContaining({
					props: expect.objectContaining({ stroke: {
						type: 0, payload: Number.parseInt("ffffffff", 16)
					} })
				})
			])
		}));
	});
});

describe("dark drawings", () => {
	it.each([
		{
			ground: "the night theme", onColour: false, tint: 0xffc1694f
		},
		{
			ground: "a full color, light at night too", onColour: true, tint: undefined
		}
	])("take the shade that shows on $ground", async ({
		onColour, tint
	}) => {
		jest.spyOn(ThemeContext, "useTheme").mockReturnValue({ scheme: THEME_PREFERENCES.DARK } as ReturnType<typeof ThemeContext.useTheme>);
		await render(createElement(TwemojiIcon, {
			emoji: "🐾", size: 20, onColour
		}));
		expect(screen.getByLabelText("🐾").props.tintColor).toEqual(tint);
		jest.restoreAllMocks();
	});
});

describe("twemojiAssetUrl", () => {
	it("keeps the variation selector in the source while using the canonical asset filename", () => {
		const crossedSwords = String.fromCodePoint(0x2694, 0xfe0f);

		expect(twemojiAssetUrl(crossedSwords)).toBe(
			"https://cdn.jsdelivr.net/gh/jdecked/twemoji@17.0.3/assets/svg/2694.svg"
		);
	});

	it("keeps every codepoint in a ZWJ sequence", () => {
		const officeWorker = String.fromCodePoint(0x1f9d1, 0x200d, 0x1f4bc);

		expect(twemojiAssetUrl(officeWorker)).toBe(
			"https://cdn.jsdelivr.net/gh/jdecked/twemoji@17.0.3/assets/svg/1f9d1-200d-1f4bc.svg"
		);
	});

	it("tells a screen reader the emojis it draws, and leaves a text without any as it is", async () => {
		await render(<TwemojiText>{"Fonder · 5 000 💰"}</TwemojiText>);
		expect(screen.getByLabelText("Fonder · 5 000 💰")).toBeTruthy();
		await render(<TwemojiText>{"Fonder"}</TwemojiText>);
		expect(screen.getByText("Fonder").props.accessibilityLabel).toBeUndefined();
	});

	it("renders translated emojis as image assets instead of native text", async () => {
		const femaleSymbol = String.fromCodePoint(0x26a7, 0xfe0f);
		const {
			getByLabelText, queryByText, toJSON
		} = await render(<TwemojiText emojiSize={14}>{`Femelle ${femaleSymbol}`}</TwemojiText>);

		const image = getByLabelText(femaleSymbol);
		expect(image).toBeTruthy();
		expect(toJSON()).toEqual(
			expect.objectContaining({
				children: [
					expect.objectContaining({
						type: "Text",
						children: expect.arrayContaining([
							expect.objectContaining({
								props: expect.objectContaining({ accessibilityLabel: femaleSymbol })
							})
						])
					})
				]
			})
		);
		expect(queryByText(femaleSymbol)).toBeNull();
	});
});

describe("drawings that never go missing", () => {
	it("ships every emoji of the game: run scripts/twemoji.mjs after adding one", () => {
		const icons = readFileSync(join(__dirname, "../../../Lib/src/CrowniclesIcons.ts"), "utf8");
		const emojis = [...icons.matchAll(/"([^"\n]*\p{Extended_Pictographic}[^"\n]*)"/gu)].map(([, emoji]) => emoji);
		expect(emojis.length).toBeGreaterThan(500);
		expect(emojis.filter(emoji => typeof twemojiSource(emoji) === "string")).toEqual([]);
	});

	it("tries again a drawing it had to download, instead of leaving a blank", async () => {
		jest.useFakeTimers();
		const unknown = "\u{1F9AB}\u{200D}\u{1F525}";
		await render(<TwemojiIcon emoji={unknown} size={20} />);
		const first = screen.getByLabelText(unknown);
		await fireEvent(first, "error", { nativeEvent: { error: "offline" } });
		await act(async () => jest.advanceTimersByTime(1_000));
		expect(screen.getByLabelText(unknown)).not.toBe(first);
		jest.useRealTimers();
	});
});

describe("emojis among words", () => {
	/** Where a glyph sits relative to the baseline, upwards, with Inter's capitals 0.727 of the font size tall. */
	const capitalsMiddle = (fontSize: number): number => fontSize * 0.727 / 2;

	it.each([
		[12, 12],
		[14, 14],
		[14.5, 14.5],
		[25, 30]
	])("centres a %s pt text's %s pt emoji on its capitals rather than standing it on the baseline", (fontSize, emojiSize) => {
		const emoji = inlineEmoji({ fontSize }, emojiSize);
		expect(emoji.size / 2 - emoji.offset).toBeCloseTo(capitalsMiddle(fontSize));
	});

	it("draws an emoji as tall as the letters of its text unless another size is asked", () => {
		expect(inlineEmoji({
			fontSize: 13, lineHeight: 18
		}).size).toBe(13);
		expect(inlineEmoji({
			fontSize: 13, lineHeight: 18
		}, 16).size).toBe(16);
	});

	it.each<[TextStyle & { fontSize: number }, number]>([
		[
			{
				fontSize: 12, lineHeight: 17
			}, 30
		],
		[{ fontSize: 10 }, 20]
	])("keeps an emoji asked taller than the line of %j within that line, where iOS would cut it", (textStyle, emojiSize) => {
		const emoji = inlineEmoji(textStyle, emojiSize);
		const line = textStyle.lineHeight ?? textStyle.fontSize * 1.21;

		// Inter's capitals sit in the middle of the line: an emoji centred on them spans the middle ± half its size.
		expect(line / 2 - emoji.size / 2).toBeGreaterThanOrEqual(0);
		expect(line / 2 + emoji.size / 2).toBeLessThanOrEqual(line);
	});

	it("raises the emojis with the words iOS centres in a line taller than they need", () => {
		const natural = inlineEmoji({ fontSize: 16.5 }, 16);
		const tall = inlineEmoji({
			fontSize: 16.5, lineHeight: 25
		}, 16);
		expect(natural.offset - tall.offset).toBeCloseTo((25 - 16.5 * 1.21) / 2);
	});

	it("gives a line opening with an emoji a first character, for the height iOS takes from it", () => {
		expect(lineStart("🔥 Peu commun")).toBe("\u200B");
		expect(lineStart("Peu commun 🔥")).toBe("");
		expect(lineStart("")).toBe("");
	});

	it("lowers each emoji of a text by what its own text size asks", async () => {
		const femaleSymbol = String.fromCodePoint(0x26a7, 0xfe0f);
		const { getAllByLabelText } = await render(<TwemojiText textStyle={{ fontSize: 20 }}>{femaleSymbol}</TwemojiText>);
		const [, image] = getAllByLabelText(femaleSymbol);
		const expected = inlineEmoji({ fontSize: 20 });
		expect(image.props.style).toEqual(expect.objectContaining({
			width: 20, height: 20, transform: [{ translateY: expected.offset }]
		}));
		expect(expected.offset).toBeGreaterThan(0);
	});
});

describe("inline emojis on a phone set to larger text", () => {
	it("grow and settle as much as the words around them (#5110)", () => {
		const style = {
			fontSize: 16, lineHeight: 24
		};
		const usual = inlineEmoji(style);
		jest.spyOn(PixelRatio, "getFontScale").mockReturnValue(2);

		expect(inlineEmoji(style)).toEqual({
			size: usual.size * 2, offset: usual.offset * 2
		});
	});
});
