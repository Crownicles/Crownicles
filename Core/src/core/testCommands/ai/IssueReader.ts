import {
	asSeconds, Millisecond
} from "../../../../../Lib/src/types/TimeTypes";
import { secondsToMilliseconds } from "../../../../../Lib/src/utils/TimeUtils";
import { CrowniclesLogger } from "../../../../../Lib/src/logs/CrowniclesLogger";

/**
 * Public repository, read without any key: GitHub allows 60 requests an hour
 */
const ISSUES_URL = "https://api.github.com/repos/Crownicles/Crownicles/issues";

const REQUEST_TIMEOUT: Millisecond = secondsToMilliseconds(asSeconds(15));

/**
 * Time an issue is kept, as its reproduction usually takes several requests in a row
 */
const CACHE_TIME: Millisecond = secondsToMilliseconds(asSeconds(600));

const MAX_COMMENTS = 10;

const MAX_BODY_LENGTH = 6000;

const MAX_COMMENT_LENGTH = 1500;

const MAX_IMAGES = 5;

/**
 * The Claude API accepts 10 MB once encoded in base64, which adds a third
 */
const MAX_IMAGE_BYTES = 7_000_000;

const IMAGE_TYPES = [
	"image/png",
	"image/jpeg",
	"image/gif",
	"image/webp"
];

/**
 * A number alone may be an amount: the issue must be named as such
 */
const ISSUE_MENTION = /(?:#|\bissues?[\s/#]*|\bticket\s+|\bbug\s+|\br[eé]pro\w*\s+(?:(?:le|la|l'|the)\s*)?)(?<number>\d{1,6})\b/iu;

/**
 * "check that 5331 is fixed": only an issue can be fixed
 */
const FIXED_ISSUE_MENTION = /\b(?<number>\d{1,6})\s+(?:(?:est|soit|is|a\s+[eé]t[eé]|was|has\s+been)\s+)?(?:bien\s+|really\s+)?(?:fix|corrig|r[eé]solu|r[eé]gl[eé])/iu;

/**
 * Images hosted by GitHub only: an issue can be written by anybody, and Core must not call any address found in it
 */
const IMAGE_URL = /https:\/\/(?:github\.com\/user-attachments\/assets|user-images\.githubusercontent\.com)\/[\w\-/.]+/gu;

export type IssueImage = {
	mediaType: string;
	base64: string;
};

export type Issue = {
	number: number;
	title: string;
	texts: string[];
	images: IssueImage[];
};

type GitHubText = { body: string | null };

type GitHubIssue = GitHubText & {
	title: string;
	comments: number;
};

type CachedIssue = {
	issue: Issue;
	expiresAt: number;
};

const issuesCache = new Map<number, CachedIssue>();

/**
 * Number of the issue mentioned in a request, null when there is none
 */
export function findIssueNumber(text: string): number | null {
	const number = (ISSUE_MENTION.exec(text) ?? FIXED_ISSUE_MENTION.exec(text))?.groups?.number;
	return number ? parseInt(number, 10) : null;
}

async function readGitHub<T>(path: string): Promise<T> {
	const response = await fetch(`${ISSUES_URL}/${path}`, {
		headers: {
			"accept": "application/vnd.github+json", "user-agent": "test-assistant"
		},
		signal: AbortSignal.timeout(REQUEST_TIMEOUT)
	});
	if (!response.ok) {
		throw new Error(`GitHub answered ${response.status} for issue ${path}`);
	}
	return await response.json() as T;
}

/**
 * Download an image, or null when it cannot be read: the text of the issue is still useful without it
 */
async function downloadImage(url: string): Promise<IssueImage | null> {
	try {
		const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT) });
		const mediaType = response.headers.get("content-type")?.split(";")[0] ?? "";
		if (!response.ok || !IMAGE_TYPES.includes(mediaType)) {
			await response.body?.cancel();
			return null;
		}
		const content = Buffer.from(await response.arrayBuffer());
		return content.length > MAX_IMAGE_BYTES
			? null
			: {
				mediaType, base64: content.toString("base64")
			};
	}
	catch (error) {
		CrowniclesLogger.warn(`Could not download an image of an issue: ${String(error)}`);
		return null;
	}
}

async function downloadImages(texts: string[]): Promise<IssueImage[]> {
	const urls = [...new Set(texts.flatMap(text => text.match(IMAGE_URL) ?? []))].slice(0, MAX_IMAGES);
	const images = await Promise.all(urls.map(downloadImage));
	return images.filter(image => image !== null);
}

async function fetchIssue(number: number): Promise<Issue> {
	const {
		title, body, comments
	} = await readGitHub<GitHubIssue>(String(number));
	const commentTexts = comments > 0
		? await readGitHub<GitHubText[]>(`${number}/comments?per_page=${MAX_COMMENTS}`)
		: [];
	const fullTexts = [body ?? "", ...commentTexts.map(comment => comment.body ?? "")];
	return {
		number,
		title,
		texts: fullTexts.map((text, index) => text.slice(0, index === 0 ? MAX_BODY_LENGTH : MAX_COMMENT_LENGTH)),
		images: await downloadImages(fullTexts)
	};
}

/**
 * Read an issue with its comments and its screenshots
 * @throws Error if the issue does not exist or GitHub does not answer
 */
export async function readIssue(number: number): Promise<Issue> {
	const cached = issuesCache.get(number);
	if (cached && cached.expiresAt > Date.now()) {
		return cached.issue;
	}
	const issue = await fetchIssue(number);
	issuesCache.clear();
	issuesCache.set(number, {
		issue, expiresAt: Date.now() + CACHE_TIME
	});
	return issue;
}
