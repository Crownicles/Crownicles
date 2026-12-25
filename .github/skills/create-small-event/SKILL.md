---
name: create-small-event
description: Step-by-step guide for creating a new Small Event (random encounter during player travel). Use this skill when asked to create, add, or implement a new small event in the Crownicles game.
---

# How to Create a New Small Event

## Overview
A Small Event is a random encounter that happens to players during travel reports. Each small event requires **6 files** across 4 services.

## Architecture: 6 Files Required

### 1. Packet Definition (Lib)
**Path:** `Lib/src/packets/smallEvents/SmallEvent{Name}Packet.ts`

Create a packet class that extends `SmallEventPacket` (no extra fields) or `SmallEventAddSomething` (if you need an `amount` field).

```typescript
import { SmallEventPacket } from "./SmallEventPacket";
import { PacketDirection, sendablePacket } from "../CrowniclesPacket";

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class SmallEvent{Name}Packet extends SmallEventPacket {
    // Add any custom fields the Discord handler needs to display the event
    // Use `!` for definite assignment: myField!: number;
}
```

**Key rules:**
- Always use `@sendablePacket(PacketDirection.BACK_TO_FRONT)`
- Fields use `!` definite assignment assertion
- Extend `SmallEventAddSomething` if you only need an `amount` field
- For pet info, include `petTypeId!: number`, `petSex!: SexTypeShort`, `petNickname!: string | undefined`

### 2. Resource JSON (Core)
**Path:** `Core/resources/smallEvents/{name}.json`

```json
{
  "rarity": 1
}
```

**Rarity is a weighted probability** — higher = more frequent. Reference values:
- `1` = very rare (e.g., bigBad)
- `3` = rare (e.g., winHealth)
- `6` = uncommon (e.g., doNothing)
- `8` = moderate (e.g., fightPet)
- `40` = common (e.g., goToPVEIsland)
- `50` = very common (e.g., haunted)

### 3. Core Handler
**Path:** `Core/src/core/smallEvents/{name}.ts`

Must export `smallEventFuncs: SmallEventFuncs` with two functions:

```typescript
import { SmallEventFuncs } from "../../data/SmallEvent";
import { makePacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { SmallEvent{Name}Packet } from "../../../../Lib/src/packets/smallEvents/SmallEvent{Name}Packet";
import { Maps } from "../maps/Maps";

export const smallEventFuncs: SmallEventFuncs = {
    canBeExecuted: player => {
        // Return true/false if this event can trigger for this player
        // Common checks: Maps.isOnContinent(player), player.level >= X
        return Maps.isOnContinent(player);
    },
    executeSmallEvent: async (player, { response }): Promise<void> => {
        // Game logic here: modify player state, give rewards, etc.
        // Always push a packet at the end
        response.push(makePacket(SmallEvent{Name}Packet, { /* fields */ }));
    }
};
```

**Auto-discovery:** Core automatically loads all files from `dist/Core/src/core/smallEvents/*.js` — no manual registration needed.

**SmallEventFuncs interface:**
```typescript
type SmallEventExecutionContext = {
    response: CrowniclesPacket[];
    context: PacketContext;
    playerActiveObjects: PlayerActiveObjects;
    testArgs?: string[];
};

type SmallEventFuncs = {
    canBeExecuted: (player: Player, playerActiveObjects: PlayerActiveObjects) => boolean | Promise<boolean>;
    executeSmallEvent: (player: Locked<Player>, execution: SmallEventExecutionContext) => void | Promise<void>;
    getAdditionalLockKeys?: (player: Player) => Promise<LockKey<Model>[]>;
};
```

`executeSmallEvent` destructures only the fields of the execution context it uses (`{ response, context }`, `{ response, playerActiveObjects }`...).

**Common patterns:**
- Give tokens: `await player.addTokens({ amount: 1, response, reason: NumberChangeReason.SMALL_EVENT }); await player.save();`
- Give health: `await player.addHealth({ amount, response, reason: NumberChangeReason.SMALL_EVENT }); await player.save();`
- Random number: `RandomUtils.rangedInt(SmallEventConstants.RANGE)` or `RandomUtils.randInt(min, maxExclusive)`
- Random pick from array: `array[RandomUtils.randInt(0, array.length)]`
- Player map info: `MapLinkDataController.instance.getById(player.mapLinkId)` -> `{ startMap, endMap, tripDuration }`
- Check location: `Maps.isOnContinent(player)`, `Maps.isOnBoat(player)`, `Maps.isOnPveIsland(player)`

### 4. Icon (Lib)
**Path:** `Lib/src/CrowniclesIcons.ts`

Add an entry in the `smallEvents` object (around line 947+):

```typescript
smallEvents: {
    // ... existing entries ...
    {name}: "🎯"  // Pick an appropriate emoji
},
```

The `smallEventId` used in `CrowniclesSmallEventEmbed` must match this key.

### 5. Discord Handler
**Path:** `Discord/src/packetHandlers/handlers/SmallEventsHandler.ts`

Add a new `@packetHandler` method in the `SmallEventsHandler` class:

```typescript
// Add import at the top of the file
import { SmallEvent{Name}Packet } from "../../../../Lib/src/packets/smallEvents/SmallEvent{Name}Packet";

// Add method in SmallEventsHandler class
@packetHandler(SmallEvent{Name}Packet)
async smallEvent{Name}(context: PacketContext, packet: SmallEvent{Name}Packet): Promise<void> {
    const interaction = DiscordCache.getInteraction(context.discord!.interaction);
    const lng = interaction!.userLanguage;
    await interaction?.editReply({
        embeds: [
            new CrowniclesSmallEventEmbed(
                "{name}",  // Must match CrowniclesIcons.smallEvents key
                getRandomSmallEventIntro(lng, packet.sceneries)
                + getRandomSmallEventText("smallEvents:{name}.stories", lng, packet.sceneries, { /* template vars */ }),
                interaction.user,
                lng
            )
        ]
    });
}
```

**Key imports available:**
- `DiscordCache.getInteraction(context.discord!.interaction)` — get Discord interaction
- `getRandomSmallEventIntro(lng, packet.sceneries)` — random intro phrase
- `getRandomSmallEventText(key, lng, packet.sceneries, vars)` — pick a random text, among the common ones and those of the sceneries around the player
- `CrowniclesSmallEventEmbed(eventId, description, user, lng)` — embed builder
- `PetUtils.petToShortString(lng, nickname, typeId, sex)` — format pet name with emote
- `DisplayUtils.getPetIcon(typeId, sex)` — get pet emoji

### 6. Translations
**Path:** `Lang/fr/smallEvents.json`

Add a new entry at the end of the JSON (before the closing `}`):

```json
"{name}": {
    "stories": [
        "description narrative de ce qui se passe... **effet en gras** {emote:unitValues.health}",
        "autre variante du texte...",
        "encore une autre variante..."
    ]
}
```

**Translation rules:**
- Write at least 3-5 story variants
- Use `{{variable}}` for template variables (e.g., `{{pet}}`, `{{health, number}}`)
- Use `{emote:path}` for emojis (e.g., `{emote:unitValues.token}`, `{emote:unitValues.health}`)
- Bold important info with `**text**`
- Write French first, then add the same entry (same number of stories, same placeholders) in `Lang/{de,en,es,id,it,pt}/smallEvents.json` — the `Translations` CI workflow fails when a locale is missing a key
- NEVER use direct speech (no dialogue with quotes)
- Stories are appended to a random intro phrase, so start with lowercase

**Texts that depend on the place:** the texts of `smallEvents.json` must be true everywhere on the continent, from a forest to a desert: no tree, bush, ditch or roadside inn. A text with a scenery of its own goes to `Lang/{locale}/smallEventsSceneries.json`, under the same key followed by the scenery:

```json
"{name}": {
    "stories": {
        "forest": ["une histoire entre les arbres..."],
        "desert": ["une histoire dans le sable..."]
    }
}
```

- Sceneries: `forest`, `mountain`, `desert`, `swamp`, `ruins`, `plains`, `coast` (sea, lake and river alike) and `settlement` (near the houses of a city or a village)
- A text with variants (`stories_m`, `rewards_one`...) keeps its suffix before the scenery: `stories_m.forest`
- Core fills `packet.sceneries` for every small event, packet or collector: there is nothing to add in the packet

**Texts that tell the equipment of the player:** never write *your sword* or *your shield*, the player may fight with a banana. Core fills `packet.gear` the same way: pass `...getGearReplacements(packet.gear)` in the vars and use a phrase of `smallEvents:gear`, for example `$t(smallEvents:gear.draw.{{weaponLook}})` (raised fists, drawn blade…) or `$t(smallEvents:gear.guard.{{armorLook}})` (raised shield, crossed arms…). The looks come from the tags of the items (`ShownGear.ts`).
- The scenery texts are added to the common ones in the draw, and a place can have several sceneries (La Dune is `desert` and `coast`)

## Useful Data Models

### Player
- `player.mapLinkId` -> current travel link
- `player.level` -> player level
- `player.petId` -> player's pet ID (null if no pet)
- `player.health` / `player.getMaxHealth()`
- `player.guildId` -> guild ID (null if no guild)

### PetExpedition
- `PetExpedition.findAll({ where: { mapLocationId, status: ExpeditionConstants.STATUS.IN_PROGRESS } })` — find active expeditions on a map
- `PetExpeditions.getActiveExpeditionForPlayer(playerId)` — get player's active expedition

### PetEntity
- `PetEntities.getById(id)` -> `PetEntity`
- `petEntity.getBasicInfo()` -> `{ petTypeId, petSex, petNickname }`
- `petEntity.isFeisty()` — check if pet is feisty

### MapLink
- `MapLinkDataController.instance.getById(mapLinkId)` -> `{ startMap, endMap, tripDuration }`

## Checklist Before Committing

- [ ] Packet class in `Lib/src/packets/smallEvents/` with `@sendablePacket(PacketDirection.BACK_TO_FRONT)`
- [ ] Resource JSON in `Core/resources/smallEvents/` with appropriate rarity
- [ ] Core handler in `Core/src/core/smallEvents/` exporting `smallEventFuncs`
- [ ] Icon added to `CrowniclesIcons.smallEvents` in `Lib/src/CrowniclesIcons.ts`
- [ ] Discord handler method in `Discord/src/packetHandlers/handlers/SmallEventsHandler.ts`
- [ ] French translations in `Lang/fr/smallEvents.json` with 3+ story variants, translated in every other locale of `Lang/`
- [ ] `node .github/scripts/check-translations.mjs parity Lang` passes
- [ ] ESLint passes on all modified files
- [ ] TypeScript compiles with `npx tsc --noEmit` in Core, Lib, and Discord
- [ ] All tests pass with `pnpm test` in Core
