import { Badge } from "./types/Badge";
import { MoonPhaseId } from "./constants/SkyConstants";

type EventPossibilities = {
	end: { [outcomeId: string]: string };
} & Record<string, string | { [outcomeId: string]: string }>;

export const CrowniclesIcons: {
	effects: {
		[effectId: string]: string;
	};
	events: {
		[eventId: string]: EventPossibilities;
	};
	mapTypes: {
		[mapType: string]: string;
	};
	smallEvents: {
		[smallEventId: string]: string;
	};
	pets: {
		[petId: string]: {
			emoteFemale: string;
			emoteMale: string;
		};
	};
	monsters: {
		[monsterId: string]: string;
	};
	armors: { [itemId: string]: string };
	weapons: { [itemId: string]: string };
	potions: { [itemId: string]: string };
	objects: { [itemId: string]: string };
	classes: { [classId: string]: string };
	witchSmallEvent: {
		[ingredient: string]: string;
	};
	badPetSmallEvent: {
		[choiceId: string]: string;
	};
	cartSmallEvent: {
		accept: string;
		refuse: string;
	};
	altarSmallEvent: {
		contribute: string;
		refuse: string;
	};
	infoFightSmallEvent: {
		showHandednessInfo: string;
	};
	fightCommand: {
		accept: string;
		aiThinking: string;
		clipboard: string;
		crossedSwords: string;
		shield: string;
		fighterStats: string;
		gameStats: string;
		gloryChange: string;
		handshake: string;
		refuse: string;
	};
	blessingCommand: {
		active: string;
		timeLeft: string;
		triggeredBy: string;
		topContributor: string;
		contributors: string;
	};
	clocks: { [clockId: string]: string };
	pveFights: {
		waitABit: string;
		startFight: string;
	};
	foods: { [foodId: string]: string };
	collectors: {
		accept: string;
		refuse: string;
		lottery: {
			easy: string;
			medium: string;
			hard: string;
		};
		interactPoorCoin: string;
		warning: string;
		question: string;
		back: string;
		switch: string;
		previousPage: string;
		nextPage: string;
	};
	fightActions: {
		[actionId: string]: string;
	};
	defensePersonalities: { [personality: string]: string };
	classKinds: {
		[classKind: string]: string;
	};
	announcements: {
		trophy: string; christmas: string; gift: string; blessing: string;
	};
	commands: {
		[commandId: string]: string;
	};
	unitValues: {
		[unitValueId: string]: string;
	};
	shopItems: {
		[shopItemId: string]: string;
	};
	badges: { [badgeId in Badge]: string; };
	itemKinds: string[];
	notifications: {
		bell: string;
		sendLocation: string;
		here: string;
		enableAll: string;
		disableAll: string;
		types: { [notificationId: string]: string };
	};
	missions: {
		[missionId: string]: string;
	};
	kingChallenge: {
		icon: string;
		tierReached: string;
		tierPending: string;
	};
	sky: {
		notebook: string;
		asteroid: string;
		grazer: string;
		fireball: string;
		eclipse: string;
		aurora: string;
		fullMoon: string;
		moonPhases: Record<MoonPhaseId, string>;
	};
	quests: {
		icon: string;
		stepDone: string;
		stepCurrent: string;
		completed: string;
	};
	messages: {
		validate: string;
		refuse: string;
		notReplied: string;
		dm: string;
		description: string;
		item: string;
		info: string;
		pin: string;
	};
	fightPetActions: {
		[actionId: string]: string;
	};
	rewards: {
		[rewardId: string]: string;
	};
	goblets: {
		[gobletId: string]: string;
	};
	sex: {
		male: string;
		female: string;
	};
	diet: { [dietId: string]: string };
	petInformation: {
		[petInfoId: string]: string;
	};
	equipCommand: {
		equipped: string;
		reserve: string;
		swap: string;
	};
	petCommand: {
		petButton: string;
		pet: string;
	};
	expedition: {
		locations: {
			[locationId: string]: string;
		};
		map: string;
		loot: string;
		risk: Record<string, string>;
		reward: string;
		duration: string;
		terrain: {
			trivial: string;
			easy: string;
			moderate: string;
			challenging: string;
			treacherous: string;
		};
		food: string;
		love: string;
		talisman: string;
		cloneTalisman: string;
		veilTalisman: string;
		recall: string;
		speed: string;
		slow: string;
		liked: string;
		disliked: string;
	};
	leagues: {
		[leagueId: string]: string;
	};
	top: {
		badges: {
			first: string;
			second: string;
			third: string;
			fourth: string;
			fifth: string;
			self: string;
			sameContext: string;
			default: string;
		};
		afk: string;
		allTime: string;
		weekly: string;
		congrats: string;
		error: string;
		guild: string;
	};
	petTransfer: {
		deposit: string;
		switch: string;
		withdraw: string;
	};
	navigation: {
		adventure: string;
		profile: string;
		pet: string;
		guild: string;
		fight: string;
		journal: string;
	};
	other: { [otherId: string]: string };
	guild: {
		icon: string;
		chief: string;
		elder: string;
		member: string;
		isOnPveIsland: string;
		isOnBoat: string;
		countAsAnAlly: string;
		cannotBeJoinedOnBoat: string;
		membersCount: string;
	};
	networks: {
		website: string;
		discord: string;
	};
	languages: {
		[languageId: string]: string;
	};
	languageFlavors: {
		[languageFlavorId: string]: string;
	};
	rarity: string[];
	loveLevels: string[];
	userKind: {
		[UserKindId: string]: string;
	};
	inventory: {
		[inventoryId: string]: string;
	};
	itemNatures: string[];
	itemCategories: string[];
	choiceEmotes: string[];
	profile: {
		displayAllBadgeEmote: string;
	};
	fightHistory: {
		won: string;
		lost: string;
		draw: string;
		menu: string;
	};
	items: {
		drinkPotion: string;
	};
	city: {
		exit: string;
		stay: string;
		services: {
			blacksmith: string;
			scrapDealer: string;
			royalBlacksmith: string;
			enchanter: string;
			bossArchivist: string;
		};
		inn: string;
		innSleep: string;
		shops: { [shopId: string]: string };
		home: { [level: number]: string };
		manageHome: string;
		homePurchases: {
			buy: string;
			move: string;
		};
		guildDomain: {
			menu: string;
			shop: string;
			shelter: string;
			pantry: string;
			trainingGround: string;
			recruitmentOffice: string;
		};
		guildDomainNotary: string;
		apartmentNotary: {
			menu: string;
			buy: string;
			claimRent: string;
			statusRented: string;
			statusEmpty: string;
			repayDebt: string;
		};
		back: string;
		blacksmith: {
			upgrade: string;
			disenchant: string;
			enchantmentTransfer: string;
		};
		homeUpgrades: {
			bed: string;
			chest: string;
			potionStation: string;
			upgradeEquipment: string;
			garden: string;
			earthQuality: string;
			cooking: string;
		};
		gardenStatus: {
			empty: string;
			ready: string;
			growing: string;
			seed: string;
			compost: string;
			water: string;
			remoteHarvestTalisman: string;
		};
		chestActions: {
			inventory: string;
			deposit: string;
			withdraw: string;
			swap: string;
		};
	};
	meals: {
		[mealId: string]: string;
	};
	rooms: {
		[roomId: string]: string;
	};
	enchantmentTypes: {
		damage: string;
		health: string;
		defense: string;
		speed: string;
		magic: string;
		other: string;
	};
	cookingGrades: {
		[gradeName: string]: string;
	};
	cookingStations: {
		[stationIndex: number]: string;
	};
	cookingRecipeTypes: {
		[recipeType: string]: string;
	};
	defaultMaterial: string;
	materials: {
		[materialId: string]: string;
	};
	plants: {
		[plantId: string]: string;
	};
	alterationRemedies: {
		[remedy: string]: string;
	};
	affectionSheet: {
		naturalEnd: string;
		heal: string;
	};
} = {
	effects: {
		notStarted: "👶",
		dead: "💀",
		none: "😃",
		sleeping: "😴",
		drunk: "🤪",
		freezing: "🥶",
		feetHurt: "🦶",
		hurt: "🤕",
		sick: "🤢",
		jailed: "🔒",
		injured: "😵",
		occupied: "🕑",
		starving: "🤤",
		confounded: "😖",
		scared: "😱",
		lost: "🧐",
		healed: "🏥",
		fished: "🐟",
		working: "👨‍🔧",
		burning: "🥵",
		tired: "🥱",
		slow: "🐌",
		soaked: "💧",
		wellFed: "🍗",
		famished: "🦴",
		hypothermia: "🧊",
		terrified: "😨",
		deadDrunk: "🍺",
		infectedWound: "🦠",
		feverish: "🤧",
		weakened: "🥴",
		astray: "🌫️"
	},
	events: {
		1: {
			cutTree: "🪓",
			end: { 0: "💤" },
			otherWay: "🗺️",
			turnBack: "↩️"
		},
		10: {
			advice: "🗣️",
			end: { 0: "🚶" },
			help: "🎣",
			push: "🖐️",
			skip: "🏃"
		},
		11: {
			end: {
				0: "🕑",
				1: "👀",
				2: "🐈‍⬛"
			},
			followHint: "🧭",
			forest: "🌲",
			oppositeSide: "🚶",
			questionStranger: "🕵️"
		},
		12: {
			craftBoat: "🚣",
			end: {
				0: "🕑",
				1: "🕑",
				2: "😴"
			},
			otherWay: "🚶",
			searchBridge: "🌉",
			swim: "🏊"
		},
		13: {
			end: {
				0: "🚶",
				1: "🗺️",
				2: "🧭",
				3: "🪈"
			},
			goAway: "🚶",
			goForge: "🔨",
			goInn: "🏠",
			goMarket: "🎪",
			helpCityGuards: "🛡️",
			seekInformation: "🕵️"
		},
		14: {
			chatWorker: "🤝",
			end: { 0: "🌾" },
			goAway: "🚶",
			inspectForge: "🧐",
			stayNight: "🛏️"
		},
		15: {
			end: {
				0: "🕑",
				1: "🕑",
				2: "🚪"
			},
			skip: "🏃",
			steal: "🕵️",
			trade: "💰"
		},
		16: {
			end: {
				0: "👁️",
				1: "⏳",
				2: "👽"
			},
			enterCastle: "🏰",
			searchRiver: "🌊",
			skip: "🏃",
			walkAround: "🚶"
		},
		17: {
			end: {
				0: "🕑",
				1: "🕑",
				2: "🐅",
				3: "😴"
			},
			fruits: "🍏",
			hunt: "🦌",
			mushrooms: "🍄",
			salad: "🥗",
			scavenge: "🧺",
			skip: "🏃"
		},
		18: {
			end: {
				0: "🕑",
				1: "🕑",
				2: "🦍",
				3: "🪵"
			},
			investigate: "🕵️",
			searchScaffolding: "🧗",
			searchSite: "🗺️",
			skip: "🏃"
		},
		19: {
			buryCarcass: "⚰️",
			butch: "🔪",
			cook: "🔥",
			end: {
				0: "🤔",
				1: "🐺",
				2: "😵",
				3: "🦖"
			},
			inspectCarcass: "🔍",
			skip: "🏃"
		},
		2: {
			end: {
				0: "🐶",
				1: "🩸",
				2: "🐾",
				3: "🐕",
				4: "💤"
			},
			followDog: "🐕",
			intimidateDog: "😠",
			skip: "🏃"
		},
		20: {
			alert: "🤙",
			end: {
				0: "🚶",
				1: "😨",
				2: "🐾",
				3: "🐒",
				4: "🤝"
			},
			intimidate: "😠",
			negotiateBribe: "💰",
			skip: "🚶",
			surpriseAttack: "👊"
		},
		21: {
			crossBridge: "🌉",
			end: {
				0: "🕑",
				1: "🚶",
				2: "🪨",
				3: "🐐",
				4: "🌉",
				5: "🧔",
				6: "🧔",
				7: "🐦",
				8: "🪢"
			},
			otherWay: "🚶"
		},
		22: {
			buy: "💶",
			end: {
				0: "👀",
				1: "👀",
				2: "🍎",
				3: "😴",
				4: "😠",
				5: "🐾",
				6: "🪧"
			},
			skip: "🚶",
			steal: "🍎"
		},
		23: {
			end: {
				0: "👀",
				1: "🎭",
				2: "😱",
				3: "🐾",
				4: "🍲",
				5: "🖼️",
				6: "🪨",
				7: "👏"
			},
			help: "🔨",
			skip: "🚶"
		},
		24: {
			end: {
				0: "🚶",
				1: "🚶",
				2: "😊",
				3: "🤝",
				4: "🐾",
				5: "🐈‍⬛",
				6: "🐦‍⬛",
				7: "👀",
				8: "😈",
				9: "💃"
			},
			foodStand: "🍢",
			gameStand: "🎯",
			itemStand: "🎪"
		},
		25: {
			dontHelp: "🚶",
			end: {
				0: "👀",
				1: "👀",
				2: "🐈",
				3: "👽",
				4: "💀",
				5: "😶"
			},
			help: "🤝",
			steal: "🕵️"
		},
		26: {
			end: {
				0: "👀",
				1: "🕊️",
				2: "👀",
				3: "😢"
			},
			goAway: "🚶",
			steal: "💸",
			tell: "🗣️",
			trySave: "👊"
		},
		27: {
			end: {
				0: "👀",
				1: "🤕",
				2: "🧗",
				3: "😅",
				4: "🪙",
				5: "👑",
				6: "🦇",
				7: "😠",
				8: "🐘"
			},
			goDown: "👇",
			skip: "🚶",
			useBucket: "🪣"
		},
		28: {
			accept: "✅",
			deny: "❌",
			end: {
				0: "😶",
				1: "🍵",
				2: "🌾",
				3: "🏃",
				4: "😂",
				5: "😴",
				6: "🐘",
				7: "👻",
				8: "🎒",
				9: "🪨"
			}
		},
		29: {
			end: {
				0: "🥵",
				1: "🚶",
				2: "🏜️",
				3: "🌊",
				4: "😴"
			},
			restHere: "😴",
			restTree: "🌴",
			searchWater: "🔍"
		},
		3: {
			abandon: "▶️",
			end: { 0: "▶️" },
			mineIt: "🔨",
			pickLock: "🪝",
			searchKey: "🔑"
		},
		30: {
			duke: "🤴",
			end: {
				0: "🚶",
				1: "🚶",
				2: "🐒",
				3: "🍰"
			},
			gift: "🎁",
			party: "🎉",
			steal: "🍌"
		},
		31: {
			end: {
				0: "🚶",
				1: "😨",
				2: "👣",
				3: "🛡️",
				4: "🐾"
			},
			hide: "🌿",
			keepGoing: "🚶",
			wave: "👋"
		},
		32: {
			end: {
				0: "👛",
				1: "🏃",
				2: "🚶",
				3: "💧",
				4: "😵",
				5: "🍖",
				6: "🎒"
			},
			heal: "💉",
			kill: "🔪",
			yell: "🗣️"
		},
		33: {
			chat: "👄",
			eat: "🍗",
			end: {
				0: "🐐",
				1: "🐐",
				2: "🐐",
				3: "🫕",
				4: "😴",
				5: "🚪",
				6: "🤗",
				7: "🐕",
				8: "🐎",
				9: "🎻",
				10: "🐾",
				11: "✨"
			},
			skip: "🚶",
			steal: "🕵️"
		},
		34: {
			end: {
				0: "😵",
				1: "🚶",
				2: "💰",
				3: "👛",
				4: "🐦",
				5: "🐎",
				6: "😠",
				7: "🍲"
			},
			food: "🥗",
			health: "🩹",
			kind: "🎁",
			money: "💰"
		},
		35: {
			deny: "❌",
			end: {
				0: "🚶",
				1: "😴",
				2: "🥴",
				3: "👀",
				4: "🐟",
				5: "🐘"
			},
			steal: "💰",
			test: "🍺"
		},
		36: {
			end: {
				0: "🚶",
				1: "🚶",
				2: "💤",
				3: "👀"
			},
			goAway: "🚶",
			goInn: "🏡",
			stealJeweler: "💸",
			talkJeweler: "🗣️"
		},
		37: {
			end: {
				0: "🤔",
				1: "💧",
				2: "🔎",
				3: "🥣",
				4: "🦀",
				5: "🐦"
			},
			run: "🏃",
			shelter: "🪨",
			walk: "🚶"
		},
		38: {
			buyCheap: "💸",
			buyExpensive: "💰",
			deny: "❌",
			end: {
				0: "🗣️",
				1: "👥",
				2: "😴",
				3: "🛞",
				4: "🛞",
				5: "💪",
				6: "🪵",
				7: "😒",
				8: "🌿",
				9: "🚶"
			},
			steal: "🕵️"
		},
		39: {
			convoy: "🚶",
			end: {
				0: "🗣️",
				1: "💸",
				2: "🤨",
				3: "💪",
				4: "🐟"
			},
			follow: "🕵️",
			meal: "🍖",
			steal: "🤑"
		},
		4: {
			end: {
				0: "🏃",
				1: "⏳",
				2: "🌠",
				3: "😴",
				4: "🍲",
				5: "🔮"
			},
			skip: "🏃",
			wish: "🗣️"
		},
		40: {
			askAdvices: "🗣️",
			breakIn: "🔎",
			end: {
				0: "🚶",
				1: "🚶",
				2: "🍄",
				3: "💰",
				4: "😴",
				5: "🔓",
				6: "🌲"
			},
			goBack: "🚶"
		},
		41: {
			corrupt: "🕵️",
			end: {
				0: "🗣️",
				1: "🕑",
				2: "🚶",
				3: "🎶",
				4: "😠",
				5: "🐾",
				6: "👛",
				7: "🍲"
			},
			escape: "🔓",
			explain: "🗣️",
			playDead: "💀",
			wait: "🕑"
		},
		42: {
			ask: "🥩",
			end: {
				0: "🤷",
				1: "😴",
				2: "👜",
				3: "🫐",
				4: "🍄",
				5: "😨",
				6: "🐾"
			},
			feign: "😎",
			help: "🏹"
		},
		43: {
			continue: "⬆️",
			end: {
				0: "🚶",
				1: "🚶",
				2: "🚶",
				3: "😴",
				4: "🐾",
				5: "🧿"
			},
			fight: "⚔️",
			goBack: "⬇️",
			shelter: "🛡️"
		},
		44: {
			end: {
				0: "🚶",
				1: "👏",
				2: "🌀",
				3: "👛",
				4: "🔥",
				5: "🦫",
				6: "😒",
				7: "🪨"
			},
			help: "🤝",
			push: "😈",
			watch: "👀"
		},
		45: {
			askJoin: "⤴️",
			end: {
				0: "🕵️",
				1: "🚶",
				2: "😱",
				3: "🤐"
			},
			goAlone: "🚶",
			skip: "▶️",
			talk: "🔊"
		},
		46: {
			end: {
				0: "🚶",
				1: "🤧",
				2: "😅",
				3: "💃",
				4: "🐾",
				5: "😴"
			},
			singCrazyLove: "🤪",
			singHero: "⚔️",
			singLove: "🥰",
			singRoyalty: "👑",
			singSober: "🪕",
			singWork: "🪕"
		},
		47: {
			end: {
				0: "🚶",
				1: "🏃",
				2: "🕵️",
				3: "😴",
				4: "🪟"
			},
			goAway: "🚶",
			help: "⚔️",
			tell: "🗣️"
		},
		48: {
			end: {
				0: "🚶",
				1: "🤺",
				2: "🌌",
				3: "💥",
				4: "🥵",
				5: "💰",
				6: "🪶",
				7: "🍖",
				8: "👀",
				9: "🐍",
				10: "👻"
			},
			fight: "⚔️",
			meetHim: "🤝"
		},
		49: {
			eatIt: "🍖",
			end: {
				0: "🐚",
				1: "🚶",
				2: "🦶",
				3: "😅",
				4: "🧒",
				5: "🦀",
				6: "😴"
			},
			helpIt: "🤝",
			takeIt: "💞"
		},
		5: {
			end: {
				0: "🤑",
				1: "🐸",
				2: "🐴",
				3: "🌿",
				4: "😴",
				5: "🐾",
				6: "🐕"
			},
			keepGoing: "🚶",
			rest: "💦"
		},
		50: {
			ask: "🗣️",
			climb: "🌴",
			end: {
				0: "☀️",
				1: "🥥",
				2: "💦",
				3: "🌙"
			},
			leave: "🚶",
			nap: "😴"
		},
		51: {
			end: {
				0: "😴",
				1: "💥",
				2: "🦊",
				3: "🧔",
				4: "🧔",
				5: "🍀",
				6: "🐦"
			},
			goBack: "🚶‍♂️",
			search: "🔎",
			stairs: "↗️"
		},
		52: {
			deny: "❌",
			end: {
				0: "🚶",
				1: "👞",
				2: "💸",
				3: "👑",
				4: "😴",
				5: "🐾",
				6: "🪨"
			},
			play: "👥",
			playFight: "⚔️",
			teach: "🏹"
		},
		53: {
			accept: "✅",
			deny: "❌",
			end: {
				0: "😶",
				1: "👀",
				2: "📦",
				3: "😴",
				4: "🧀",
				5: "😱",
				6: "🐟"
			},
			steal: "🕵️"
		},
		54: {
			bet: "🪙",
			end: {
				0: "🗣️",
				1: "😵‍💫",
				2: "🚶",
				3: "🪙",
				4: "🍖",
				5: "🏳️",
				6: "🌭"
			},
			help: "🤝",
			look: "👥",
			visit: "🚶"
		},
		55: {
			climb: "🧗",
			cut: "🪓",
			end: {
				0: "🤷",
				1: "🚶",
				2: "👥",
				3: "🐺",
				4: "🐺",
				5: "🍌",
				6: "🐾",
				7: "👥"
			},
			otherWay: "🚶"
		},
		56: {
			beach: "🏖️",
			drinkBlack: "⚫",
			drinkRandom: "🍸",
			end: {
				0: "💥",
				1: "😶",
				2: "🍵",
				3: "😴",
				4: "🏃",
				5: "🥶",
				6: "🤕",
				7: "⛺"
			},
			refuse: "❌"
		},
		57: {
			continue: "🌊",
			end: {
				0: "🦀",
				1: "🤤",
				2: "🌊",
				3: "👃",
				4: "🪨",
				5: "🐦",
				6: "😴"
			},
			findMeal: "🦀",
			settle: "🌞"
		},
		58: {
			continue: "🚶",
			end: {
				0: "🤔",
				1: "⛺",
				2: "🪱",
				3: "🔥",
				4: "🧪",
				5: "🐸",
				6: "😠",
				7: "🍞",
				8: "😴"
			},
			goAlchemist: "🍵",
			shortcut: "🏃"
		},
		6: {
			end: {
				0: "🕑",
				1: "🐦",
				2: "👂",
				3: "🐻",
				4: "🍲",
				5: "🪓",
				6: "🪓",
				7: "🔥"
			},
			goAway: "🏃",
			goDeeper: "🔦",
			search: "🔍"
		},
		60: {
			end: {
				0: "🖼️",
				1: "🤔"
			},
			takeArmor: "🛡️",
			takePet: "🐾",
			takeWeapon: "⚔️"
		},
		61: {
			end: {
				0: "😶",
				1: "📜"
			},
			giveName: "🗣️",
			insist: "✋",
			turnBack: "↩️"
		},
		62: {
			deny: "✖️",
			end: {
				0: "🥓",
				1: "🐕",
				2: "🐝",
				3: "🐕",
				4: "💫",
				5: "🎒",
				6: "💰",
				7: "🐶",
				8: "😶",
				9: "🍖"
			},
			searchPatures: "🍀",
			searchVines: "🍇",
			searchWheat: "🎑"
		},
		63: {
			end: {
				0: "🌙",
				1: "🍺",
				2: "🗯️",
				3: "💡",
				4: "🐾",
				5: "😱",
				6: "🛏️"
			},
			faceThem: "⚔️",
			goAway: "🏃",
			helpThem: "😈",
			warnEveryone: "🔊"
		},
		64: {
			accept: "🏰",
			deny: "❌",
			end: {
				0: "🤔",
				1: "✅",
				2: "📜",
				3: "🪶",
				4: "😮",
				5: "👋",
				6: "😴",
				7: "👀",
				8: "🎒"
			}
		},
		65: {
			end: {
				0: "💰",
				1: "❤️",
				2: "💎",
				3: "⭐",
				4: "🏅",
				5: "⚔️",
				6: "🛡️",
				7: "📦",
				8: "👻",
				9: "⛄"
			},
			hopeArmor: "🛡️",
			hopeGems: "💎",
			hopeGlory: "🏅",
			hopeHealthy: "❤️",
			hopeItem: "📦",
			hopeMoney: "💰",
			hopePet: "🐕‍🦺",
			hopeWeapon: "⚔️",
			hopeXP: "⭐"
		},
		66: {
			end: {
				0: "😖",
				1: "😖",
				2: "😨",
				3: "🙃",
				4: "😴",
				5: "📿",
				6: "👻",
				7: "🐘",
				8: "🍪",
				9: "🍲",
				10: "🐦",
				11: "🗺️"
			},
			hints: "ℹ️",
			run: "🏝️",
			search: "🔎"
		},
		67: {
			accept: "🍺",
			deny: "✋",
			end: {
				0: "🥱",
				1: "👀",
				2: "🤢",
				3: "🌿",
				4: "🐘",
				5: "🦜",
				6: "🐈",
				7: "🪨",
				8: "🍾"
			},
			help: "⚓"
		},
		68: {
			checkDate: "🗓️",
			end: {
				0: "🚶",
				1: "👀",
				2: "📓",
				3: "😴",
				4: "🦉",
				5: "🍀",
				6: "📚",
				7: "😠"
			},
			read: "📖",
			steal: "📔"
		},
		69: {
			accept: "👍",
			compromise: "🤝",
			deny: "✋",
			end: {
				0: "👁️",
				1: "😶",
				2: "🍃",
				3: "🐾"
			}
		},
		7: {
			check: "🚪",
			end: {
				0: "🚶",
				1: "👻",
				2: "🙃",
				3: "🦇"
			},
			skip: "🚶"
		},
		70: {
			end: {
				0: "💤",
				1: "🌪️",
				2: "🏹",
				3: "⛏️",
				4: "🏜️",
				5: "🐾"
			},
			explore: "🔍",
			shelter: "🪜",
			skip: "🚶"
		},
		71: {
			accept: "🍖",
			clearChannel: "💧",
			deny: "❌",
			end: {
				0: "🚫",
				1: "😠",
				2: "🦦",
				3: "💨",
				4: "📓",
				5: "🚰"
			},
			steal: "💸"
		},
		72: {
			end: {
				0: "🗣️",
				1: "🧠",
				2: "💎",
				3: "🤕",
				4: "👀",
				5: "😴",
				6: "👛",
				7: "🎯"
			},
			joinArchery: "🎯",
			joinJoust: "🐴",
			joinMelee: "⚔️",
			joinPoetry: "📜",
			searchFood: "🍴"
		},
		73: {
			end: {
				0: "👤",
				1: "🖌️",
				2: "💼",
				3: "🐈",
				4: "🎩",
				5: "🐅",
				6: "😴",
				7: "🐕",
				8: "🏃",
				9: "🏃",
				10: "🏃",
				11: "👜",
				12: "👀"
			},
			goAway: "🚶‍♂️",
			look: "👀",
			shame: "🗯️"
		},
		74: {
			eat: "🍽️",
			end: {
				0: "🐟",
				1: "🐦",
				2: "😴",
				3: "🪶"
			},
			prank: "🃏",
			run: "🏃",
			smell: "👃"
		},
		75: {
			accept: "⚓",
			askAbout: "🗺️",
			end: {
				0: "🏝️",
				1: "🏝️",
				2: "🏝️",
				3: "🏏"
			},
			refuse: "⛔"
		},
		76: {
			end: {
				0: "🚶‍♂️",
				1: "🐈",
				2: "🔒",
				3: "☕"
			},
			explore: "🔍",
			help: "🤝",
			question: "❓"
		},
		77: {
			approach: "👋",
			claim: "🙋",
			end: {
				0: "🌲",
				1: "😴",
				2: "🍲",
				3: "🕳️"
			},
			flee: "🏃‍♂️",
			hide: "👁️"
		},
		78: {
			call: "📢",
			end: {
				0: "⏳",
				1: "👀",
				2: "🎶",
				3: "👻",
				4: "🐾",
				5: "🔥",
				6: "🐟",
				7: "🧛"
			},
			goDown: "⬇️",
			prudent: "🚶‍♂️",
			wait: "⏸️"
		},
		79: {
			ask: "💬",
			end: {
				0: "👀",
				1: "😴",
				2: "🎒",
				3: "🐐",
				4: "👻",
				5: "🧀",
				6: "🧛"
			},
			follow: "🐐",
			help: "🤝",
			overtake: "🏃‍♂️",
			stepAside: "👋"
		},
		8: {
			end: {
				0: "🚶",
				1: "👀",
				2: "🎨",
				3: "🎨",
				4: "🥾",
				5: "🥶",
				6: "🧗",
				7: "🐦"
			},
			forest: "🌲",
			plains: "🏞️"
		},
		80: {
			end: {
				0: "🦇",
				1: "😶",
				2: "🪨",
				3: "😴",
				4: "🎃",
				5: "🔥",
				6: "👻"
			},
			followPath: "🚶",
			turnAround: "⤵️"
		},
		81: {
			end: {
				0: "🚶",
				1: "🖼️",
				2: "👣",
				3: "😱",
				4: "🪑",
				5: "🔮",
				6: "👻",
				7: "🕸️",
				8: "🕯️"
			},
			randomRoom: "🚪",
			visitBasement: "🕸️",
			visitFloor: "↗️",
			visitLobby: "🔍"
		},
		82: {
			alertGuards: "📢",
			end: {
				0: "🪙",
				1: "🎭",
				2: "💰",
				3: "🎭",
				4: "🦶",
				5: "😴",
				6: "🐘",
				7: "👀",
				8: "🧗"
			},
			enterOpening: "🕳️",
			helpGuards: "🧱",
			moveOn: "➡️"
		},
		83: {
			accuse: "🫵",
			end: {
				0: "🧍",
				1: "🫂",
				2: "👮",
				3: "😶",
				4: "😴",
				5: "🪶",
				6: "🧪"
			},
			help: "🤝",
			observe: "👀"
		},
		84: {
			cheat: "🪤",
			compete: "🎣",
			end: {
				0: "🌅",
				1: "🚶",
				2: "😴",
				3: "🐟",
				4: "👀"
			},
			observe: "🕵️"
		},
		85: {
			attackArcher: "🗡️",
			end: {
				0: "🪨",
				1: "🚶",
				2: "💰",
				3: "🏹",
				4: "👻",
				5: "😐"
			},
			forceChains: "⛓️",
			payToll: "🪙"
		},
		86: {
			boat: "🛶",
			cabin: "📖",
			end: {
				0: "🚶",
				1: "🚶",
				2: "🪞",
				3: "👤",
				4: "😴",
				5: "🐦",
				6: "🐸",
				7: "🪨"
			},
			fish: "🎣",
			herbs: "🌾",
			ponton: "🌫️",
			reflect: "🪞"
		},
		87: {
			climb: "🪜",
			end: {
				0: "🚶",
				1: "🔨",
				2: "🥄",
				3: "🫐",
				4: "👵",
				5: "😠",
				6: "🧗",
				7: "🎃"
			},
			throwStone: "🪨",
			walkAround: "👣"
		},
		88: {
			capture: "🫳",
			crush: "🦶",
			end: {
				0: "🚶",
				1: "🪲",
				2: "🌬️",
				3: "🧣",
				4: "😴",
				5: "💃",
				6: "👻",
				7: "🐾",
				8: "🦔"
			},
			ignore: "🤷"
		},
		89: {
			bow: "🙇",
			end: {
				0: "🚶",
				1: "⏳",
				2: "🐕",
				3: "👀"
			},
			ignore: "🚶",
			otherAlley: "↪️",
			stepAside: "↔️"
		},
		9: {
			end: {
				0: "🚶",
				1: "🧐"
			},
			help: "🔎",
			makeFork: "🪵",
			skip: "▶️"
		},
		90: {
			end: {
				0: "🚶",
				1: "🪶",
				2: "💤",
				3: "🦃",
				4: "🍺"
			},
			feast: "🍗",
			protect: "🛡️"
		},
		91: {
			end: {
				0: "👀",
				1: "⏳",
				2: "🐟",
				3: "🦭",
				4: "🤝",
				5: "🪢",
				6: "🧭"
			},
			force: "⚔️",
			pay: "💰",
			sneak: "🤫"
		},
		92: {
			end: {
				0: "🥨",
				1: "🤕",
				2: "🍞",
				3: "💨",
				4: "🐾",
				5: "🍺"
			},
			join: "👊",
			leave: "🚪",
			separate: "🤝",
			trophy: "🧌"
		},
		93: {
			boast: "🦚",
			end: {
				0: "🪕",
				1: "🎶",
				2: "😂",
				3: "🛡️",
				4: "🐾",
				5: "💸",
				6: "📜",
				7: "🕵️"
			},
			pay: "🪙",
			skip: "🚶"
		},
		94: {
			climb: "🌳",
			end: {
				0: "😨",
				1: "🪨",
				2: "🐺",
				3: "💦"
			},
			face: "🛡️",
			fire: "🔥",
			ration: "🍖",
			river: "🌊"
		},
		95: {
			dodge: "💨",
			end: {
				0: "🚶",
				1: "😶"
			},
			holdGuard: "🛡️",
			strikeFirst: "⚔️"
		},
		96: {
			end: {
				0: "🚶",
				1: "👏"
			},
			greetRowan: "👋",
			sparStudent: "🤺",
			watchSilently: "👀"
		},
		97: {
			end: {
				0: "👀",
				1: "🛡️",
				2: "🪙",
				3: "😴",
				4: "🦶",
				5: "🐴"
			},
			skip: "🚶",
			steal: "🏃",
			strike: "⚔️",
			talk: "💬"
		}
	},
	mapTypes: {
		abyss: "🕳️",
		be: "🏖️",
		castleEntrance: "🏰",
		castleThrone: "🪑",
		cavern: "🌊",
		ci: "🏘️",
		continent: "🗺️",
		creek: "🌅",
		crystalCavern: "💎",
		de: "🏜️",
		fo: "🌳",
		iceBeach: "🌨️",
		la: "🚣‍♂️",
		mine: "🪨",
		mo: "⛰️",
		pl: "🌺",
		pveExit: "⛴️",
		ri: "🏞️",
		ro: "🛣️",
		ruins: "🏚️",
		testZone: "👾",
		tundra: "🌲",
		vi: "🛖",
		volcano: "🌋",
		icePeak: "🏔️",
		blessedDoors: "⛩️",
		undergroundLake: "💧",
		dragonsNest: "🪹",
		mistyPath: "🌫️",
		hauntedHouse: "👻"
	},
	smallEvents: {
		advanceTime: "⌛",
		bigBad: "😱",
		boatAdvice: "⛴️",
		bonusGuildPVEIsland: "😱",
		botFacts: "💮",
		botVote: "🗳️",
		cart: "🚗",
		class: "🔖",
		doNothing: "🚶",
		dwarfPetFan: "⛏️",
		epicItemShop: "🌟",
		fightPet: "😾",
		findItem: "❕",
		findMission: "📜",
		findPet: "🐕",
		findPotion: "⚗️",
		goToPVEIsland: "⛴️",
		gobletsGame: "🥛",
		interactOtherPlayers: "💬",
		leagueReward: "✨",
		lottery: "🎰",
		limoges: "🏺",
		pet: "🐕‍🦺",
		petFood: "🍖",
		badPet: "🐺",
		shop: "🛒",
		smallBad: "😖",
		space: "🪐",
		staffMember: "📖",
		ultimateFoodMerchant: "🍲",
		winEnergy: "⚡",
		winEnergyOnIsland: "🔋",
		winGuildXP: "⭐",
		winHealth: "❤️",
		winPersonalXP: "⭐",
		witch: "🧹",
		infoFight: "🏰",
		haunted: "🦴",
		findMaterial: "🔎",
		expeditionAdvice: "🗺️",
		petDropToken: "🪙",
		altar: "⛩️",
		farmer: "🧑‍🌾",
		gardener: "🌱",
		outcomeTimeGain: "⏩",
		arenaVeteran: "🏟️",
		crater: "🕳️",
		reputation: "📣"
	},
	pets: {
		0: {
			emoteFemale: "❌",
			emoteMale: "❌"
		},
		1: {
			emoteFemale: "🐕",
			emoteMale: "🐕"
		},
		10: {
			emoteFemale: "🐔",
			emoteMale: "🐓"
		},
		100: {
			emoteFemale: "👻",
			emoteMale: "👻"
		},
		101: {
			emoteFemale: "🧛‍♀️",
			emoteMale: "🧛‍♂️"
		},
		102: {
			emoteFemale: "🧚‍♀️",
			emoteMale: "🧚"
		},
		103: {
			emoteFemale: "✴️",
			emoteMale: "✴️"
		},
		11: {
			emoteFemale: "🐦",
			emoteMale: "🐦"
		},
		12: {
			emoteFemale: "🦆",
			emoteMale: "🦆"
		},
		13: {
			emoteFemale: "🐎",
			emoteMale: "🐎"
		},
		14: {
			emoteFemale: "🐢",
			emoteMale: "🐢"
		},
		15: {
			emoteFemale: "🐍",
			emoteMale: "🐍"
		},
		16: {
			emoteFemale: "🦎",
			emoteMale: "🦎"
		},
		17: {
			emoteFemale: "🐑",
			emoteMale: "🐏"
		},
		18: {
			emoteFemale: "🐐",
			emoteMale: "🐐"
		},
		19: {
			emoteFemale: "🦃",
			emoteMale: "🦃"
		},
		2: {
			emoteFemale: "🐩",
			emoteMale: "🐩"
		},
		20: {
			emoteFemale: "🦊",
			emoteMale: "🦊"
		},
		21: {
			emoteFemale: "🐻",
			emoteMale: "🐻"
		},
		22: {
			emoteFemale: "🐨",
			emoteMale: "🐨"
		},
		23: {
			emoteFemale: "🐸",
			emoteMale: "🐸"
		},
		24: {
			emoteFemale: "🐒",
			emoteMale: "🐒"
		},
		25: {
			emoteFemale: "🐧",
			emoteMale: "🐧"
		},
		26: {
			emoteFemale: "🦉",
			emoteMale: "🦉"
		},
		27: {
			emoteFemale: "🦇",
			emoteMale: "🦇"
		},
		28: {
			emoteFemale: "🐺",
			emoteMale: "🐺"
		},
		29: {
			emoteFemale: "🐗",
			emoteMale: "🐗"
		},
		3: {
			emoteFemale: "🐈",
			emoteMale: "🐈"
		},
		30: {
			emoteFemale: "🦭",
			emoteMale: "🦭"
		},
		31: {
			emoteFemale: "🦛",
			emoteMale: "🦛"
		},
		32: {
			emoteFemale: "🦙",
			emoteMale: "🦙"
		},
		33: {
			emoteFemale: "🦢",
			emoteMale: "🦢"
		},
		34: {
			emoteFemale: "🦩",
			emoteMale: "🦩"
		},
		35: {
			emoteFemale: "🦝",
			emoteMale: "🦝"
		},
		36: {
			emoteFemale: "🦨",
			emoteMale: "🦨"
		},
		37: {
			emoteFemale: "🦡",
			emoteMale: "🦡"
		},
		38: {
			emoteFemale: "🦫",
			emoteMale: "🦫"
		},
		39: {
			emoteFemale: "🦥",
			emoteMale: "🦥"
		},
		4: {
			emoteFemale: "🐈‍⬛",
			emoteMale: "🐈‍⬛"
		},
		40: {
			emoteFemale: "🐿️",
			emoteMale: "🐿️"
		},
		41: {
			emoteFemale: "🦔",
			emoteMale: "🦔"
		},
		42: {
			emoteFemale: "🐻‍❄️",
			emoteMale: "🐻‍❄️"
		},
		43: {
			emoteFemale: "🐼",
			emoteMale: "🐼"
		},
		44: {
			emoteFemale: "🦂",
			emoteMale: "🦂"
		},
		45: {
			emoteFemale: "🐊",
			emoteMale: "🐊"
		},
		46: {
			emoteFemale: "🐘",
			emoteMale: "🐘"
		},
		47: {
			emoteFemale: "🦓",
			emoteMale: "🦓"
		},
		48: {
			emoteFemale: "🦏",
			emoteMale: "🦏"
		},
		49: {
			emoteFemale: "🐪",
			emoteMale: "🐪"
		},
		5: {
			emoteFemale: "🐁",
			emoteMale: "🐁"
		},
		50: {
			emoteFemale: "🐫",
			emoteMale: "🐫"
		},
		51: {
			emoteFemale: "🦒",
			emoteMale: "🦒"
		},
		52: {
			emoteFemale: "🦘",
			emoteMale: "🦘"
		},
		53: {
			emoteFemale: "🦚",
			emoteMale: "🦚"
		},
		54: {
			emoteFemale: "🦜",
			emoteMale: "🦜"
		},
		55: {
			emoteFemale: "🦦",
			emoteMale: "🦦"
		},
		56: {
			emoteFemale: "🐅",
			emoteMale: "🐅"
		},
		57: {
			emoteFemale: "🦁",
			emoteMale: "🦁"
		},
		58: {
			emoteFemale: "🦅",
			emoteMale: "🦅"
		},
		59: {
			emoteFemale: "🦤",
			emoteMale: "🦤"
		},
		6: {
			emoteFemale: "🐹",
			emoteMale: "🐹"
		},
		60: {
			emoteFemale: "🐆",
			emoteMale: "🐆"
		},
		61: {
			emoteFemale: "🦣",
			emoteMale: "🦣"
		},
		62: {
			emoteFemale: "🕊️",
			emoteMale: "🕊️"
		},
		63: {
			emoteFemale: "🦄",
			emoteMale: "🦄"
		},
		64: {
			emoteFemale: "🐉",
			emoteMale: "🐉"
		},
		65: {
			emoteFemale: "🦖",
			emoteMale: "🦖"
		},
		66: {
			emoteFemale: "🟣",
			emoteMale: "🔵"
		},
		67: {
			emoteFemale: "⛄",
			emoteMale: "⛄"
		},
		68: {
			emoteFemale: "🦆",
			emoteMale: "🦆"
		},
		69: {
			emoteFemale: "☃️",
			emoteMale: "☃️"
		},
		7: {
			emoteFemale: "🐇",
			emoteMale: "🐇"
		},
		70: {
			emoteFemale: "👽",
			emoteMale: "👽"
		},
		71: {
			emoteFemale: "🐙",
			emoteMale: "🐙"
		},
		72: {
			emoteFemale: "🐧",
			emoteMale: "🐧"
		},
		73: {
			emoteFemale: "🐟",
			emoteMale: "🐟"
		},
		74: {
			emoteFemale: "🐠",
			emoteMale: "🐠"
		},
		75: {
			emoteFemale: "🐡",
			emoteMale: "🐡"
		},
		76: {
			emoteFemale: "🪼",
			emoteMale: "🪼"
		},
		77: {
			emoteFemale: "🦈",
			emoteMale: "🦈"
		},
		78: {
			emoteFemale: "🐋",
			emoteMale: "🐋"
		},
		79: {
			emoteFemale: "🐳",
			emoteMale: "🐳"
		},
		8: {
			emoteFemale: "🐄",
			emoteMale: "🐂"
		},
		80: {
			emoteFemale: "🦐",
			emoteMale: "🦐"
		},
		81: {
			emoteFemale: "🦞",
			emoteMale: "🦞"
		},
		82: {
			emoteFemale: "🐬",
			emoteMale: "🐬"
		},
		83: {
			emoteFemale: "🐦‍🔥",
			emoteMale: "🐦‍🔥"
		},
		84: {
			emoteFemale: "🦕",
			emoteMale: "🦕"
		},
		85: {
			emoteFemale: "🐌",
			emoteMale: "🐌"
		},
		86: {
			emoteFemale: "🦀",
			emoteMale: "🦀"
		},
		87: {
			emoteFemale: "🦌",
			emoteMale: "🦌"
		},
		88: {
			emoteFemale: "🐃",
			emoteMale: "🐃"
		},
		89: {
			emoteFemale: "🦬",
			emoteMale: "🦬"
		},
		9: {
			emoteFemale: "🐖",
			emoteMale: "🐖"
		},
		90: {
			emoteFemale: "🦧",
			emoteMale: "🦧"
		},
		91: {
			emoteFemale: "🦍",
			emoteMale: "🦍"
		},
		92: {
			emoteFemale: "🐥",
			emoteMale: "🐥"
		},
		93: {
			emoteFemale: "🐀",
			emoteMale: "🐀"
		},
		94: {
			emoteFemale: "🐦‍⬛",
			emoteMale: "🐦‍⬛"
		},
		95: {
			emoteFemale: "🐦‍⬛",
			emoteMale: "🐦‍⬛"
		},
		96: {
			emoteFemale: "🫏",
			emoteMale: "🫏"
		},
		97: {
			emoteFemale: "🪿",
			emoteMale: "🪿"
		},
		98: {
			emoteFemale: "🦌",
			emoteMale: "🦌"
		},
		99: {
			emoteFemale: "🎃",
			emoteMale: "🎃"
		}
	},
	monsters: {
		bandit: "🥷",
		giantFish: "🐟",
		boar: "🐗",
		mercenary: "🤺",
		corruptGuard: "💂",
		blackKnight: "🛡️",
		sorren: "⚔️",
		spider: "🕷️",
		slimyMutant: "🦠",
		skeleton: "💀",
		rockGolem: "🗿",
		magmaTitan: "🌋",
		forestTroll: "🧌",
		whiteWolf: "🐺",
		shinyElementary: "✨",
		crocodile: "🐊",
		yukiOnna: "❄️",
		celestialGuardian: "🌌",
		maleIceDragon: "🐲",
		femaleIceDragon: "🐉",
		turtle: "🐢",
		waterSpirit: "✨",
		mermaid: "🧜‍♀️",
		kraken: "🦑",
		captainCrow: "🏴‍☠️",
		leviathan: "🐉"
	},
	armors: {
		0: "⬛",
		1: "👁️",
		10: "🛡️",
		100: "🎭",
		101: "♨️",
		102: "💠",
		103: "🛡️",
		104: "🛡️",
		105: "🛡️",
		106: "🧰",
		107: "🛰️",
		108: "👻",
		109: "🫐",
		11: "🛡️",
		110: "🌿",
		111: "🧀",
		12: "🛡️",
		13: "🛡️",
		14: "🛡️",
		15: "🛡️",
		16: "🛡️",
		17: "🔆",
		18: "🥋",
		19: "🦺",
		2: "⛑️",
		20: "👨‍👩‍👧‍👦",
		21: "🦾",
		22: "🤖",
		23: "🌂",
		24: "🛡️",
		25: "🛡️",
		26: "🏉",
		27: "✨",
		28: "🛡️",
		29: "🛡️",
		3: "🛡️",
		30: "🛡️",
		31: "🛡️",
		32: "🛡️",
		33: "🛡️",
		34: "🛡️",
		35: "🛡️",
		36: "🛡️",
		37: "🛡️",
		38: "🛡️",
		39: "🪖",
		4: "🛡️",
		40: "🐢",
		41: "🪙",
		42: "🪖",
		43: "🪣",
		44: "🧱",
		45: "♟️",
		46: "🪟",
		47: "🏯",
		48: "🧥",
		49: "🧥",
		5: "🛡️",
		50: "🥼",
		51: "⛺",
		52: "🛡️",
		53: "🛡️",
		54: "🗿",
		55: "🤡",
		56: "🥱",
		57: "🪶",
		58: "🧞",
		59: "🧙",
		6: "🤺",
		60: "🧔🏻",
		61: "✨",
		62: "🛡️",
		63: "🍃",
		64: "🛡️",
		65: "🍌",
		66: "🛡️",
		67: "🦷",
		68: "✨",
		69: "🦏",
		7: "👘",
		70: "♨️",
		71: "🎩",
		72: "😷",
		73: "🏰",
		74: "🏰",
		75: "💉",
		76: "💀",
		77: "🌵",
		78: "🧢",
		79: "🦅",
		8: "🛡️",
		80: "🔮",
		81: "🤖",
		82: "⚪",
		83: "🏛️",
		84: "🛡️",
		85: "🛡️",
		86: "🛡️",
		87: "🛡️",
		88: "🦓",
		89: "🛡️",
		9: "🛡️",
		90: "🛡️",
		91: "🛡️",
		92: "🏯",
		93: "🚐",
		94: "⚡",
		95: "🤖",
		96: "🧙",
		97: "💎",
		98: "🔩",
		99: "🔩"
	},
	objects: {
		0: "⬛",
		1: "🏳️",
		10: "👞",
		11: "👼🏽",
		12: "🌑",
		13: "🍂",
		14: "🍎",
		15: "🍏",
		16: "💗",
		17: "📕",
		18: "📘",
		19: "📙",
		2: "🎲",
		20: "📗",
		21: "📿",
		22: "🏴",
		23: "⚜️",
		24: "🛢️",
		25: "🕯️",
		26: "🏺",
		27: "🎷",
		28: "🎸",
		29: "💳",
		3: "💎",
		30: "🦿",
		31: "😹",
		32: "🥄",
		33: "🎃",
		34: "🧸",
		35: "🧲",
		36: "🩹",
		37: "⛷️",
		38: "🌀",
		39: "💠",
		4: "🏵️",
		40: "👼",
		41: "🏺",
		42: "🕝",
		43: "🍌",
		44: "🍎",
		45: "🟧",
		46: "🌟",
		47: "📖",
		48: "🎥",
		49: "🧴",
		5: "🌝",
		50: "🥾",
		51: "🧹",
		52: "🧼",
		53: "🎖️",
		54: "📯",
		55: "💰",
		56: "🎰",
		57: "👠",
		58: "🪐",
		59: "🍫",
		6: "🔮",
		60: "🏢",
		61: "🕵️",
		62: "👁️",
		63: "⛏️",
		64: "🧱",
		65: "🎶",
		66: "🌐",
		67: "🚗",
		68: "🟦",
		69: "🎧",
		7: "⛓️",
		70: "🛏️",
		71: "🤖",
		72: "☀️",
		73: "🎢",
		74: "🌶️",
		75: "🔌",
		76: "🍖",
		77: "🧑‍⚕️",
		78: "❤️‍🩹",
		79: "🧬",
		8: "🍀",
		80: "🔋",
		81: "🔋",
		82: "🪳",
		83: "🚀",
		84: "🍀",
		85: "🧻",
		86: "🌟",
		87: "🎸",
		88: "💾",
		89: "🐟",
		9: "🗝️",
		90: "🐸",
		91: "🛰️",
		92: "🪈",
		93: "🥝",
		94: "🧯"
	},
	potions: {
		0: "⬛",
		1: "🍷",
		10: "🍇",
		11: "🍇",
		12: "⚗️",
		13: "⚗️",
		14: "⚗️",
		15: "⚗️",
		16: "🧃",
		17: "🧃",
		18: "🍸",
		19: "🍸",
		2: "🍷",
		20: "🍸",
		21: "🍸",
		22: "❤️",
		23: "❤️",
		24: "❤️",
		25: "🍹",
		26: "🥛",
		27: "🍼",
		28: "🍵",
		29: "☕",
		3: "🍷",
		30: "🥃",
		31: "🥘",
		32: "💧",
		33: "🍷",
		34: "🐣",
		35: "⛽",
		36: "🍵",
		37: "🥤",
		38: "🍶",
		39: "🧉",
		4: "🍷",
		40: "🍾",
		41: "🧪",
		42: "❤️",
		43: "🥤",
		44: "🐺",
		45: "🌱",
		46: "🌶️",
		47: "☠️",
		48: "🔋",
		49: "🥜",
		5: "🍷",
		50: "🍺",
		51: "🥫",
		52: "🥫",
		53: "🥫",
		54: "🪅",
		55: "🫕",
		56: "💩",
		57: "🩸",
		58: "🧱",
		59: "🫧",
		6: "🧪",
		60: "💦",
		61: "🚱",
		62: "🌊",
		63: "🫙",
		64: "♻️",
		65: "🫗",
		66: "🧋",
		67: "🧃",
		68: "🧃",
		69: "🍯",
		7: "🧪",
		70: "🧅",
		71: "🗻",
		72: "⛈️",
		73: "☕",
		74: "🫗",
		75: "🌵",
		76: "🚿",
		77: "🛵",
		78: "🧼",
		79: "🪷",
		8: "🧪",
		80: "🥶",
		81: "✒️",
		82: "🛏️",
		83: "🌂",
		84: "🪶",
		85: "💉",
		86: "🍸",
		87: "🏴‍☠️",
		88: "🐌",
		89: "♨️",
		9: "🧪",
		90: "🥔",
		91: "🌊",
		92: "🧌",
		93: "🌋",
		94: "🍫",
		95: "🚀",
		96: "⌛",
		97: "⌛",
		98: "🍵",
		99: "🌙",
		100: "🍲",
		102: "🌿"
	},
	weapons: {
		0: "👊",
		1: "⚡",
		10: "⚔️",
		100: "⚰️",
		11: "🔫",
		12: "💉",
		13: "💣",
		14: "🎸",
		15: "⚔️",
		16: "⛏️",
		17: "🔧",
		18: "🪵",
		19: "🔪",
		2: "🛠️",
		20: "🌿",
		21: "⛏️",
		22: "🏹",
		23: "🍳",
		24: "✂️",
		25: "🗡️",
		26: "🏑",
		27: "🗡️",
		28: "🔨",
		29: "🔪",
		3: "🏏",
		30: "🥊",
		31: "🤜",
		32: "🎣",
		33: "🔪",
		34: "🎣",
		35: "🎣",
		36: "⚔️",
		37: "⚔️",
		38: "⚔️",
		39: "⚔️",
		4: "🏹",
		40: "⚔️",
		41: "⚔️",
		42: "🔫",
		43: "🥒",
		44: "💐",
		45: "🍌",
		46: "🔖",
		47: "❄️",
		48: "🏹",
		49: "🏹",
		5: "🔨",
		50: "🏹",
		51: "🏹",
		52: "🪒",
		53: "🪑",
		54: "🧱",
		55: "🍴",
		56: "🗡️",
		57: "🧯",
		58: "🔖",
		59: "💉",
		6: "🔪",
		60: "💉",
		61: "💉",
		62: "🦠",
		63: "💣",
		64: "🕯️",
		65: "🥢",
		66: "⚔️",
		67: "⚔️",
		68: "🤛",
		69: "⚔️",
		7: "🗡️",
		70: "🔫",
		71: "⚔️",
		72: "⚽",
		73: "🪓",
		74: "☄️",
		75: "🪃",
		76: "⚡",
		77: "🤿",
		78: "🫂",
		79: "🌂",
		8: "📌",
		80: "🎆",
		81: "🗡️",
		82: "🦶",
		83: "🤬",
		84: "🪛",
		85: "❤️",
		86: "🎭",
		87: "⚠️",
		88: "🪶",
		89: "🐉",
		9: "🔧",
		90: "🦄",
		91: "🍭",
		92: "🎮",
		93: "🍴",
		94: "💀",
		95: "🗯️",
		96: "⚛️",
		97: "🐦‍🔥",
		98: "❄️",
		99: "🦅"
	},
	classes: {
		0: "🌿",
		1: "🪓",
		10: "🏹",
		11: "🔫",
		12: "🧹",
		13: "🏇",
		14: "🦯",
		15: "🤺",
		16: "⚜️",
		17: "🔱",
		18: "⚔️",
		19: "🛡️",
		2: "🗡️",
		20: "🔫",
		21: "🤺",
		22: "⚜️",
		23: "🔱",
		24: "🧙",
		3: "⚔️",
		4: "🥊",
		5: "🪖",
		6: "⛓️",
		7: "🛡️",
		8: "🪨",
		9: "🦾"
	},
	witchSmallEvent: {
		bat: "🦇",
		beer: "🍺",
		bigWait: "🕙",
		bigWarm: "🔥",
		blood: "🩸",
		bone: "🦴",
		book: "📖",
		bubble: "🫧",
		cobweb: "🕸️",
		chicken: "🐔",
		cool: "❄️",
		crystalBall: "🔮",
		distiller: "⚗️",
		dragonScale: "🐉",
		eye: "👁️",
		feather: "🪶",
		frog: "🐸",
		greenApple: "🍏",
		heart: "🫀",
		honey: "🍯",
		iceCrystal: "🧊",
		mushroom: "🍄",
		nothing: "🤷",
		package: "📦",
		rat: "🐀",
		redApple: "🍎",
		rose: "🌹",
		scorpion: "🦂",
		sing: "🎵",
		smallWait: "⏳",
		smallWarm: "🌡️",
		snake: "🐍",
		spider: "🕷️",
		stir: "🥄",
		teeth: "🦷",
		testTube: "🧪",
		turtle: "🐢",
		wand: "🪄",
		wiltedRose: "🥀",
		windEssence: "🌬️",
		worm: "🪱"
	},
	badPetSmallEvent: {
		intimidate: "🦁",
		plead: "🙏",
		giveMeat: "🍖",
		giveVeg: "🥬",
		flee: "🏃",
		hide: "🫣",
		wait: "⏳",
		protect: "🛡️",
		distract: "🎭",
		calm: "🤗",
		imposer: "👑",
		energize: "💪"
	},
	cartSmallEvent: {
		accept: "🚗",
		refuse: "🚶"
	},
	altarSmallEvent: {
		contribute: "💰",
		refuse: "🚶"
	},
	infoFightSmallEvent: {
		showHandednessInfo: "✋"
	},
	fightCommand: {
		accept: "🔍",
		aiThinking: "🧠",
		clipboard: "📋",
		crossedSwords: "⚔️",
		shield: "🛡️",
		fighterStats: "👤",
		gameStats: "📊",
		gloryChange: "📯",
		handshake: "🤝",
		refuse: "❌"
	},
	blessingCommand: {
		active: "✨",
		timeLeft: "⏳",
		triggeredBy: "🙏",
		topContributor: "👑",
		contributors: "👥"
	},
	clocks: {
		1: "🕐",
		10: "🕙"
	},
	pveFights: {
		waitABit: "⏳",
		startFight: "⚔️"
	},
	foods: {
		herbivorousFood: "🥬",
		commonFood: "🍬",
		carnivorousFood: "🍖",
		ultimateFood: "🍲"
	},
	collectors: {
		accept: "✅",
		refuse: "❌",
		lottery: {
			easy: "👛",
			medium: "💵",
			hard: "💰"
		},
		interactPoorCoin: "🪙",
		warning: "⚠️",
		question: "❓",
		back: "↩️",
		switch: "🔄",
		previousPage: "⬅️",
		nextPage: "➡️"
	},
	fightActions: {
		drowning: "➰",
		sepulcralHunger: "🦈",
		abyssalAura: "🌑",
		aerialDiveAttack: "🦅",
		alliesArePresent: "💀",
		aqueousEvasion: "🏄",
		ambush: "😶‍🌫️",
		benediction: "👼",
		bleeding: "🩸",
		blind: "🫣",
		blizzardRageAttack: "🌨️",
		boomerangAttack: "🪃",
		boulderTossAttack: "🪨",
		breathTakingAttack: "💨",
		burned: "🥵",
		callOfTheSea: "📲",
		callPack: "🐺",
		canonAttack: "🔫",
		chargeChargeMaelstromAttack: "🌀",
		chargeChargeRadiantBlastAttack: "☀️",
		chargeChargingAttack: "🧲",
		chargeClubSmashAttack: "🏏",
		chargeDeluge: "⛈️",
		chargeMaelstromAttack: "🌀",
		chargeRadiantBlastAttack: "☀️",
		chargeUltimateAttack: "☄️",
		chargingAttack: "🧲",
		clawAttack: "🐾",
		clubSmashAttack: "🏏",
		concentrated: "🎯",
		concentration: "🎯",
		confused: "🤯",
		counterAttack: "🥊",
		crystallineArmorAttack: "🧊",
		crystalShardAttack: "🔮",
		cursed: "👻",
		cursedAttack: "😈",
		cursedByTheSea: "👻",
		cursedOfTheSea: "🔱",
		darkAttack: "✴️",
		defenseBuff: "🧘",
		deluge: "⛈️",
		dirty: "🗑️",
		divineAttack: "🙏",
		celestialLightning: "⚡",
		earthquake: "🌎",
		energeticAttack: "⚡",
		woundStrike: "🔪",
		rivalSlash: "🗡️",
		lowBlow: "👊",
		overconfidence: "😏",
		elementaryPiercingAttack: "🔮",
		eruptionAttack: "🌋",
		familyMealAttack: "🍽️",
		fatalFlight: "🐦‍⬛",
		fireAttack: "🔥",
		guardianPowerfulAttack: "🪓",
		frozen: "🥶",
		aceratedFangs: "🦷",
		frozenKissAttack: "💋",
		full: "😴",
		getDirty: "💩",
		glacialBreathAttack: "🐉",
		glacialCaveCollapseAttack: "💥",
		grabAndThrowAttack: "🥋",
		guildAttack: "🏟️",
		hammerQuakeAttack: "🔨",
		hardBiteAttack: "🦷",
		heatDrainAttack: "🌡️",
		heatMudAttack: "🏺",
		heavyAttack: "🏋️",
		hellishScream: "🗣️",
		howlAttack: "🌕",
		hydraulicHeal: "🫧",
		icySeductionAttack: "❄️",
		inkJet: "🖋️",
		intenseAttack: "😤",
		blackCorrosion: "⚫",
		isStuckInPolarEmbrace: "🤍",
		lavaWaveAttack: "♨️",
		lightRayAttack: "🔆",
		maelstromAttack: "🌀",
		magicMimicAttack: "🎭",
		magmaBathAttack: "🛀",
		mudShotAttack: "🧑‍🌾",
		mutiny: "🏴‍☠️",
		none: "🚫",
		outOfBreath: "😮‍💨",
		outrage: "😡",
		outrageAttack: "💢",
		packAttack: "🐺",
		paralyzed: "🚷",
		petrificationAttack: "🪦",
		petrified: "🗿",
		piercingAttack: "🪡",
		poisoned: "🤢",
		poisonousAttack: "🧪",
		powerfulAttack: "🪓",
		protected: "💞",
		protection: "🙅",
		quickAttack: "🗡️",
		radiantBlastAttack: "☀️",
		rageExplosion: "🤬",
		ramAttack: "🐏",
		resting: "🛏️",
		retreat: "🐚",
		roarAttack: "📢",
		rockShieldAttack: "⛰️",
		sabotageAttack: "🛠️",
		shieldAttack: "🛡️",
		skeletonCursedAttack: "👿",
		skeletonShieldAttack: "🦴",
		skeletonSimpleAttack: "🦴",
		simpleAttack: "⚔️",
		spiderPoisonAttack: "🧪",
		sing: "🎶",
		slamAttack: "🦶",
		sleeping: "😴",
		slowed: "🦥",
		soaked: "💧",
		solidification: "🧱",
		spectralRevengeAttack: "👻",
		startPolarEmbraceAttack: "🤍",
		stealth: "😶‍🌫️",
		stoneSkinAttack: "🧱",
		stunned: "😖",
		submerged: "🌊",
		summonAttack: "🧑‍🤝‍🧑",
		swallowed: "👄",
		tailWhipAttack: "🐊",
		targeted: "↩️",
		tetanized: "😱",
		tentacleBlowAttack: "🪢",
		tentacleShield: "🐙",
		tidalWave: "🌊",
		titanFireAttack: "🔥",
		ultimateAttack: "☄️",
		waterJet: "💦",
		wateryGust: "🔘",
		weak: "🤧",
		webShotAttack: "🕸️"
	},
	defensePersonalities: {
		random: "🎲",
		knightStrategist: "♟️",
		knightEnduring: "⏳",
		knightFiery: "⚡",
		tankBulwark: "🧱",
		tankRiposte: "🔄",
		paladinCrusader: "🛡️",
		paladinJusticar: "⚖️",
		gunnerStrategist: "🎯",
		gunnerBombardier: "💣",
		veteranStrategist: "🧠",
		veteranCharger: "🐗",
		mageOccultist: "🔮",
		magePyromancer: "🔥",
		mageWarlock: "🕯️"
	},
	classKinds: {
		basic: "⚖️",
		attack: "🗡️",
		defense: "🛡️",
		other: "⚗️"
	},
	announcements: {
		trophy: "🏆", christmas: "🎄", gift: "🎁", blessing: "⛩️"
	},
	commands: {
		respawn: "👼",
		classes: "📑",
		classesInfo: "🔖",
		classesDescription: "📜",
		shop: "🛒",
		language: "🌍",
		report: "📰",
		rarity: "🎰",
		vote: "🗳️",
		badges: "🎖️",
		inventory: "💼",
		ping: "🏓"
	},
	unitValues: {
		score: "🏅",
		money: "💰",
		lostMoney: "💸",
		xp: "⭐",
		gem: "💎",
		guildPoint: "🪩",
		health: "❤️",
		lostHealth: "💔",
		energy: "⚡",
		rage: "💢",
		time: "🕜",
		attack: "🗡️",
		defense: "🛡️",
		speed: "🚀",
		breath: "🌬️",
		breathRegen: "🫁",
		glory: "✨",
		timeGain: "⌛",
		none: "❌",
		token: "🪙",
		petLove: "💕",
		lostPetLove: "😿",
		karma: "⚖️",
		heldBack: "🔒"
	},
	shopItems: {
		randomItem: "❓",
		healAlteration: "🏥",
		healEnergy: "⚡",
		regen: "💓",
		moneyMouthBadge: "🤑",
		inventoryExtension: "📦",
		smallGuildXp: "⭐",
		bigGuildXp: "🌟",
		skipMission: "🧾",
		lovePointsValue: "🧑‍⚕️",
		treasure: "👑",
		plantSlotExtension: "🌿",
		marketAnalysis: "📊",
		woodCommonBundle: "🪵",
		woodUncommonBundle: "🪓",
		randomMaterialPack: "🎁"
	},
	badges: {
		[Badge.BEST_V1_PLAYER]: "🏆",
		[Badge.TOP_10_V1]: "🏅",
		[Badge.BOT_OWNER]: "👑",
		[Badge.TECHNICAL_TEAM]: "⚙️",
		[Badge.TOP_GLORY]: "✨",
		[Badge.SUPPORT]: "❤️",
		[Badge.CONTEST]: "🍀",
		[Badge.DONOR]: "💸",
		[Badge.MAJOR_BUG_REPORTER]: "🐞",
		[Badge.RANDOM]: "🎰",
		[Badge.FIRST_20_MEMBERS]: "⛑️",
		[Badge.TOP_1_BEFORE_RESET]: "🥇",
		[Badge.RICH]: "🤑",
		[Badge.ADVERTISER]: "🌟",
		[Badge.REDACTOR]: "🖋️",
		[Badge.TRANSLATOR]: "🌍",
		[Badge.TOP_WEEK]: "🎗️",
		[Badge.CHRISTMAS]: "🎄",
		[Badge.FUNNY]: "😂",
		[Badge.POWERFUL_GUILD]: "💎",
		[Badge.VERY_POWERFUL_GUILD]: "🪩",
		[Badge.TOURNAMENT_WINNER]: "⚔️",
		[Badge.EARLY_CLASS_ADOPTER]: "🔖",
		[Badge.LEGENDARY_PET]: "💞",
		[Badge.MISSION_COMPLETER]: "💍",
		[Badge.GOOD_BUG_REPORTER]: "🕊️",
		[Badge.VOTER]: "🗳️",
		[Badge.ANIMAL_LOVER]: "🐾",
		[Badge.EXPERT_EXPEDITEUR]: "🧭",
		[Badge.ORACLE_PATRON]: "⛩️",
		[Badge.SENTIMENTAL_CRAFTER]: "❤️‍🔥",
		[Badge.MASTER_CHEF]: "🍽️",
		[Badge.SKY_OBSERVER]: "🌠"
	},
	itemKinds: [
		"⚔️",
		"🛡️",
		"⚗️",
		"🧸"
	],
	notifications: {
		bell: "🔔",
		sendLocation: "📩",
		here: "💬",
		enableAll: "🔊",
		disableAll: "🔇",
		types: {
			report: "📰",
			guildDaily: "🏟️",
			guildKick: "🚪",
			playerFreedFromJail: "🔓",
			fightChallenge: "⚔️",
			guildStatusChange: "📜",
			energy: "⚡",
			dailyBonus: "📅",
			petExpedition: "🐾",
			gardenPlantReady: "🌱",
			gardenAllPlantsReady: "🧺",
			royalLetter: "✉️",
			recovered: "❤️‍🩹",
			alterationsEnded: "⌛"
		}
	},
	kingChallenge: {
		icon: "⚜️",
		tierReached: "✅",
		tierPending: "▫️"
	},
	sky: {
		notebook: "📓",
		asteroid: "☄️",
		grazer: "💫",
		fireball: "💥",
		eclipse: "🌘",
		aurora: "🌌",
		fullMoon: "🌕",
		moonPhases: {
			newMoon: "🌑",
			waxingCrescent: "🌒",
			firstQuarter: "🌓",
			waxingGibbous: "🌔",
			fullMoon: "🌕",
			waningGibbous: "🌖",
			lastQuarter: "🌗",
			waningCrescent: "🌘"
		}
	},
	quests: {
		icon: "🧭",
		stepDone: "✅",
		stepCurrent: "⏳",
		completed: "🏆"
	},
	missions: {
		expired: "📤",
		daily: "📅",
		campaign: "📖",
		sideMission: "📜",
		total: "🧾",
		book: "📖",
		rewards: "👑"
	},
	messages: {
		validate: "✅",
		refuse: "❌",
		notReplied: "🔚",
		dm: "💌",
		description: "📜",
		item: "▶️",
		info: "ℹ️",
		pin: "📌"
	},
	fightPetActions: {
		fistHit: "👊",
		runAway: "🏃",
		focusEnergy: "⚡",
		intimidate: "💪",
		baitWithMeat: "🍖",
		provoke: "😤",
		baitWithVegetables: "🥕",
		doNothing: "🤷",
		lastEffort: "🔥",
		protect: "🛡️",
		usePlayerPet: "🐾",
		playDead: "💀",
		scream: "😱",
		prayGod: "🙏",
		attackLeft: "🤛",
		attackRight: "🤜",
		helpFromMates: "🏟️",
		channelRage: "🔴",
		stealthApproach: "🗡️",
		analyze: "🧠",
		guildBanner: "🚩",
		throwRock: "🪨",
		battleCry: "📯",
		feint: "🎭",
		shareSoup: "🍲"
	},
	rewards: {
		item: "🎁",
		partialHeal: "💟"
	},
	goblets: {
		metal: "🐲",
		biggest: "🪣",
		sparkling: "✨",
		cracked: "💀"
	},
	sex: {
		male: "♂️",
		female: "♀️"
	},
	diet: {
		omnivorous: "🥪",
		herbivorous: "🥬",
		carnivorous: "🥩"
	},
	petInformation: {
		loveScore: "💖",
		diet: "🍽️",
		nextFeed: "🕙",
		fightEffect: "⚔️",
		age: "👶",
		force: "💪",
		speed: "🚀",
		feedDelay: "⏳",
		abilities: "🐾"
	},
	equipCommand: {
		equipped: "🗡️",
		reserve: "🎒",
		swap: "🔄"
	},
	petCommand: {
		petButton: "🖐️",
		pet: "😻"
	},
	expedition: {
		locations: {
			forest: "🌲",
			mountain: "⛰️",
			desert: "🏜️",
			swamp: "🌿",
			ruins: "🏛️",
			cave: "🕳️",
			plains: "🌾",
			coast: "🌊"
		},
		map: "🗺️",
		loot: "💰",
		risk: {
			trivial: "🌿",
			veryLow: "☀️",
			low: "🌤️",
			moderate: "⚡",
			high: "🔥",
			veryHigh: "⚠️",
			extreme: "💀",
			desperate: "⚰️"
		},
		reward: "🎁",
		duration: "⏱️",
		terrain: {
			trivial: "🌸",
			easy: "🌲",
			moderate: "⛰️",
			challenging: "🏔️",
			treacherous: "🌋"
		},
		food: "🍖",
		love: "💕",
		talisman: "🔮",
		cloneTalisman: "🧬",
		veilTalisman: "💠",
		recall: "🏠",
		speed: "🚀",
		slow: "🐌",
		liked: "💚",
		disliked: "💔"
	},
	leagues: {
		0: "🌲",
		1: "🗿",
		2: "⚔️",
		3: "🥉",
		4: "🥈",
		5: "🥇",
		6: "💎",
		7: "💯",
		8: "🌀",
		9: "🏆",
		10: "👑"
	},
	top: {
		badges: {
			first: "🥇",
			second: "🥈",
			third: "🥉",
			fourth: "🏅",
			fifth: "🏅",
			self: "🔵",
			sameContext: "⚪",
			default: "⚫"
		},
		afk: "👻",
		allTime: "🗓️",
		weekly: "🕤",
		congrats: "🏆",
		error: "❌",
		guild: "🏟️"
	},
	petTransfer: {
		deposit: "📥",
		switch: "🔄",
		withdraw: "📤"
	},
	navigation: {
		adventure: "🧭",
		profile: "👤",
		pet: "🐾",
		guild: "🏰",
		fight: "⚔️",
		journal: "📔"
	},
	other: {
		trash: "🗑️",
		tada: "🎉",
		guild: "🏟️",
		island: "🏝️",
		increase: "🔼",
		advice: "💡",
		why: "🤔",
		crown: "👑",
		incoming: "📥",
		outgoing: "📤",
		right: "➡️",
		look: "👀",
		paperclip: "📎",
		folder: "📁",
		cantSpeak: "🤐",
		expressionless: "😑",
		wink: "😉",
		gear: "⚙️",
		singing: "🎵",
		telescope: "🔭",
		car: "🚗",
		walking: "🚶",
		leagueUp: "↗️",
		leagueDown: "↘️",
		explosion: "💥",
		royalLetter: "✉️",
		sealedLetter: "📜",
		seal: "🏵️",
		guide: "💁‍♀️",
		iridescentPet: "🌈"
	},
	guild: {
		icon: "🏟️",
		chief: "👑",
		elder: "🎖️",
		member: "⚫",
		isOnPveIsland: "🏝️",
		isOnBoat: "⛴️",
		countAsAnAlly: "🤝",
		cannotBeJoinedOnBoat: "👻",
		membersCount: "🙎"
	},
	networks: {
		website: "🌐",
		discord: "🗣️"
	},
	languages: {
		de: "🇩🇪",
		en: "🇬🇧",
		es: "🇪🇸",
		fr: "🇫🇷",
		id: "🇮🇩",
		it: "🇮🇹",
		pt: "🇧🇷"
	},
	languageFlavors: {
		de: "🍺",
		en: "🍵",
		es: "🐂",
		fr: "🥖",
		id: "🍜",
		it: "🍕",
		pt: "🦜"
	},
	rarity: [
		"🔸",
		"🔶",
		"🔥",
		"🔱",
		"☄️",
		"💫",
		"⭐",
		"🌟",
		"💎"
	],
	loveLevels: [
		"😼",
		"😾",
		"🙀",
		"😺",
		"😻"
	],
	userKind: {
		human: "👤",
		robot: "🤖",
		pet: "🐶"
	},
	inventory: {
		empty: "⬛",
		stock: "📦",
		materials: "🧱"
	},
	itemNatures: [
		"❌",
		"❤️",
		"🚀",
		"🗡️",
		"🛡️",
		"🕥",
		"💰",
		"⚡",
		"🩹"
	],
	itemCategories: [
		"⚔️",
		"🛡️",
		"⚗️",
		"🧸"
	],
	choiceEmotes: [
		"1️⃣",
		"2️⃣",
		"3️⃣",
		"4️⃣",
		"5️⃣",
		"6️⃣",
		"7️⃣",
		"8️⃣",
		"9️⃣"
	],
	profile: {
		displayAllBadgeEmote: "🎖️"
	},
	fightHistory: {
		won: "🟢",
		lost: "🔴",
		draw: "🟡",
		menu: "📜"
	},
	items: { drinkPotion: "🥤" },
	city: {
		exit: "🏃‍➡️",
		stay: "👀",
		services: {
			blacksmith: "⚒️",
			scrapDealer: "♻️",
			royalBlacksmith: "⚒️",
			enchanter: "🔮",
			bossArchivist: "📜"
		},
		inn: "🍺",
		innSleep: "😴",
		shops: {
			royalMarket: "💎",
			generalShop: "🛒",
			materialMerchant: "📦",
			stockExchange: "💎",
			tanner: "🧳",
			herbalist: "🌿",
			lumberjack: "🪵",
			veterinarian: "🐾",
			apothecary: "⚗️"
		},
		home: {
			1: "🏕️",
			2: "🏕️",
			3: "🏚️",
			4: "🏚️",
			5: "🏠",
			6: "🏠",
			7: "🏡",
			8: "🏡"
		},
		manageHome: "🧑‍💼",
		homePurchases: {
			buy: "🏠",
			move: "📦"
		},
		guildDomain: {
			menu: "🏰",
			shop: "🛒",
			shelter: "🐾",
			pantry: "🍖",
			trainingGround: "⚔️",
			recruitmentOffice: "📢"
		},
		guildDomainNotary: "📋",
		apartmentNotary: {
			menu: "🏢",
			buy: "🔑",
			claimRent: "💰",
			statusRented: "🟢",
			statusEmpty: "⚪",
			repayDebt: "🧾"
		},
		back: "↩️",
		blacksmith: {
			upgrade: "🔧",
			disenchant: "✨",
			enchantmentTransfer: "🔀"
		},
		homeUpgrades: {
			bed: "🛏️",
			chest: "📦",
			potionStation: "🧪",
			upgradeEquipment: "🛠️",
			garden: "🌱",
			earthQuality: "↗️",
			cooking: "🔥"
		},
		gardenStatus: {
			empty: "🕳️",
			ready: "✅",
			growing: "⏳",
			seed: "🌰",
			compost: "♻️",
			water: "💧",
			remoteHarvestTalisman: "🍀"
		},
		chestActions: {
			inventory: "🎒",
			deposit: "📥",
			withdraw: "📤",
			swap: "🔄"
		}
	},
	meals: {
		breadAndCheese: "🧀",
		roastedFowl: "🍗",
		roastedBeef: "🥩",
		stew: "🍲",
		lordPie: "🥧",
		potatoSoup: "🥔",
		friedEggs: "🍳",
		curryRice: "🍛",
		sushi: "🍣",
		bravesPanOfFood: "🍳",
		fishAndChips: "🍟",
		coldVegetableStew: "🥗",
		roastedPork: "🍖",
		oysterPlatter: "🦪",
		tamale: "🫔",
		friedShrimp: "🍤",
		clamChowder: "🍲",
		grilledFish: "🐟",
		lobsterRoll: "🦞",
		jellyfishCarpaccio: "🪼",
		bread: "🍞",
		pretzels: "🥨",
		simpleSalad: "🥗"
	},
	rooms: {
		horribleRoom: "🕸️",
		simpleRoom: "🛋️",
		comfortableRoom: "🛏️",
		luxuryRoom: "👑",
		royalSuite: "💠",
		imperialSuite: "💎",
		commonRoom: "🚪"
	},
	enchantmentTypes: {
		damage: "📕",
		health: "📗",
		defense: "📘",
		speed: "📓",
		magic: "📔",
		other: "📒"
	},
	cookingGrades: {
		kitchenHelper: "🥄",
		scullion: "🍳",
		cook: "🔪",
		roaster: "🍖",
		saucier: "🍲",
		steward: "📋",
		tableChef: "🍽️",
		stoveChef: "🔥",
		kitchenMaster: "👨‍🍳",
		royalGrandChef: "👑"
	},
	cookingStations: {
		0: "🏠",
		1: "🫕",
		2: "⚒️",
		3: "🧪",
		4: "🔥",
		5: "👨‍🍳"
	},
	cookingRecipeTypes: {
		POTION_HEALTH: "❤️",
		POTION_ENERGY: "⚡",
		POTION_TIME_SPEEDUP: "⌛",
		POTION_DEFENSE: "🛡️",
		POTION_ATTACK: "🗡️",
		POTION_SPEED: "🚀",
		PETFOOD_SALAD: "🥬",
		PETFOOD_CANDY: "🍬",
		PETFOOD_MEAT: "🍖",
		PETFOOD_ULTIMATE: "🍲",
		MATERIAL_CRAFT: "🧱",
		REMEDY_HERBAL_TEA: "🍵",
		REMEDY_MOON_INFUSION: "🌙",
		REMEDY_HOT_SOUP: "🍲",
		REMEDY_HEALING_BALM: "🌿"
	},
	defaultMaterial: "🧱",
	materials: {
		2: "🌿",
		77: "✨",
		34: "💎",
		35: "🔥",
		53: "🌙",
		80: "🌟",
		33: "💧",
		69: "🌈",
		62: "🐦‍🔥",
		76: "🐉",
		70: "⚒️",
		14: "🟤",
		24: "🍂",
		90: "🪙",
		13: "🟡",
		86: "🧳",
		16: "🔧",
		4: "🔩",
		58: "🌰",
		64: "🌲",
		51: "🍁",
		88: "🌰",
		9: "🌳",
		84: "🪵",
		18: "🌲",
		31: "⚫",
		37: "🌱",
		25: "🧶",
		20: "👕",
		47: "🧵",
		45: "🌾",
		49: "🪢",
		75: "🕸️",
		12: "🪢",
		57: "🪢",
		7: "🟠",
		43: "🟡",
		50: "🪶",
		71: "🍂",
		39: "🛠️",
		22: "⚙️",
		67: "💎",
		55: "🍄‍🟫",
		32: "🫐",
		10: "🌿",
		66: "🍄",
		38: "🐡",
		17: "🌰",
		36: "🍄",
		65: "☢️",
		3: "🦠",
		21: "🧨",
		82: "🧂",
		1: "🧪",
		46: "💧",
		44: "⚔️",
		23: "🫙",
		56: "🧪",
		28: "🛢️",
		6: "🧴",
		48: "🐑",
		42: "🐐",
		63: "🐖",
		26: "🐄",
		29: "🦌",
		78: "🐍",
		83: "🌱",
		27: "🐊",
		11: "🦬",
		59: "🌳",
		52: "🍃",
		54: "🌱",
		15: "🏜️",
		8: "🎋",
		41: "🌿",
		19: "🌌",
		87: "🌹",
		40: "👻",
		73: "🌿",
		89: "🕯️",
		68: "💧",
		74: "🌲",
		30: "🌸",
		60: "🌑",
		61: "📔",
		72: "🔥",
		5: "💜",
		81: "🔩",
		85: "🛠️",
		79: "🛡️"
	},
	plants: {
		1: "🌿",
		2: "☘️",
		3: "🌙",
		4: "🌱",
		5: "🍄",
		6: "🍃",
		7: "🔥",
		8: "🥩",
		9: "💎",
		10: "🌳"
	},
	alterationRemedies: {
		bed: "🛏️",
		meal: "🍲",
		sleep: "💤",
		cityArrival: "🏘️",
		guildBonus: "🛡️",
		herbalTea: "🍵",
		moonInfusion: "🌙",
		hotSoup: "🍲",
		healingBalm: "🌿"
	},
	affectionSheet: {
		naturalEnd: "⏳",
		heal: "🩹"
	}
};
