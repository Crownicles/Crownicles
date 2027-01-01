import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import {
	findIssueNumber, readIssue
} from "../../../../src/core/testCommands/ai/IssueReader";
import { CrowniclesLogger } from "../../../../../Lib/src/logs/CrowniclesLogger";

const IMAGE = "https://github.com/user-attachments/assets/7f32d8af-e068-453a-a9e8-3c3a9be8fe75";

describe("findIssueNumber", () => {
	it.each([
		["met moi dans l'état pour reproduire 5675", 5675],
		["repro #5320", 5320],
		["reproduis le bug 5320", 5320],
		["l'issue 42 stp", 42],
		["https://github.com/Crownicles/Crownicles/issues/5320", 5320],
		["bug 5320", 5320],
		["je veux check que 5331 est fix", 5331],
		["vérifie que la 5331 a été corrigée", 5331],
		["check 5331 is fixed", 5331]
	])("finds the issue of %s", (text, number) => {
		expect(findIssueNumber(text)).toBe(number);
	});

	it.each([
		["donne moi 5000 pièces"],
		["niveau 50 et 300 gemmes"],
		["reproduis le combat avec 5000 de vie"],
		["event 26"]
	])("finds no issue in %s", text => {
		expect(findIssueNumber(text)).toBeNull();
	});
});

describe("readIssue", () => {
	const fetchMock = vi.fn<typeof fetch>();
	let nextNumber = 1000;

	function answer(answers: Record<string, () => Response>): void {
		fetchMock.mockImplementation(url => {
			const key = Object.keys(answers).find(end => String(url).endsWith(end));
			return Promise.resolve(key ? answers[key]() : new Response("", { status: 404 }));
		});
	}

	const image = (type = "image/png"): Response => new Response("ABC", { headers: { "content-type": type } });

	beforeEach(() => {
		nextNumber++;
		fetchMock.mockReset();
		vi.stubGlobal("fetch", fetchMock);
		vi.spyOn(CrowniclesLogger, "warn").mockImplementation(() => undefined);
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it("reads the text, the comments and the screenshots once", async () => {
		answer({
			[`/${nextNumber}`]: () => Response.json({
				title: "Bug", body: `Étapes <img src="${IMAGE}" />`, comments: 1
			}),
			"/comments?per_page=10": () => Response.json([{ body: "Pareil" }]),
			[IMAGE]: () => image()
		});

		const issue = await readIssue(nextNumber);
		expect(issue).toEqual({
			number: nextNumber, title: "Bug", texts: [`Étapes <img src="${IMAGE}" />`, "Pareil"], images: [{
				mediaType: "image/png", base64: "QUJD"
			}]
		});

		expect(await readIssue(nextNumber)).toBe(issue);
		expect(fetchMock).toHaveBeenCalledTimes(3);
	});

	it("only calls GitHub, whatever the addresses written in the issue", async () => {
		answer({
			[`/${nextNumber}`]: () => Response.json({
				title: "Bug", body: "![](http://192.168.1.50/a.png) ![](https://evil.test/a.png) ![](https://github.com.evil.test/user-attachments/assets/a)", comments: 0
			})
		});

		expect((await readIssue(nextNumber)).images).toEqual([]);
		expect(fetchMock).toHaveBeenCalledOnce();
	});

	it("keeps the text when a screenshot is a video or is missing", async () => {
		const missing = `${IMAGE}0`;
		answer({
			[`/${nextNumber}`]: () => Response.json({
				title: "Bug", body: `${IMAGE} ${missing}`, comments: 0
			}),
			[IMAGE]: () => image("video/mp4")
		});

		await expect(readIssue(nextNumber)).resolves.toMatchObject({
			title: "Bug", images: []
		});
	});

	it("fails on an unknown issue", async () => {
		answer({});

		await expect(readIssue(nextNumber)).rejects.toThrow("404");
	});
});
