---
applyTo: 'App/**,WsPackets/**,RestWs/**'
---
# Working on the Crownicles mobile app

Read this before touching `App/`, `WsPackets/` or `RestWs/`. It complements, and does not repeat,
`review-checklist.instructions.md`, which still applies in full.

## The one thing to understand first

**Core is the game.** It already exists, it is frontend-agnostic, and Discord has been consuming it
in production for years. The mobile app is a *second frontend*, never a second implementation.

Two consequences that decide most design questions:

- **No game rule lives in `App/`.** No balance value, no reward computation, no eligibility check. If
  a screen needs a number the server does not send, the fix is a packet field, not a constant.
- **Game values the app needs up front travel with the assets bundle.** Prices, level thresholds,
  input rules (`GameRules` in `WsPackets/src/objects/GameRules.ts`) are built from Lib's constants by
  `RestWs/src/services/GameRules.ts` and read in the app through `gameRules()`. Never copy such a
  value into `WsPackets` or `App/`: an installed app would keep the old one until a store release.
- **Typed text is checked with the rule Core applies.** Lib's `TextRuleConstants` describe each field
  as data; `checkText(input, TEXT_RULE_IDS.X)` / `checkWholeNumber(input, range)` return the value to
  send and a `Lock` that `TextField` shows under the field. A RestWs test keeps the app's
  `findTextIssue` verdicts equal to Lib's.
- **No data shape is invented.** `Lib/src/packets/` already defines 53 command packets and 55
  collectors, with their exact fields and optionals. Copy that shape; never guess one.

## Who does what

| Service | Owns | Must never |
| --- | --- | --- |
| `Core` | Game rules, state, collectors, persistence | Know that a mobile app exists |
| `Lib` | Packets and types shared between Core and its frontends | Contain frontend code |
| `RestWs` | Authentication boundary, translation Lib <-> WsPackets, MQTT bridge | Contain game logic |
| `WsPackets` | The wire contract between the app and RestWs | Import from `Lib`, `Core` or `Discord` |
| `App` | Presentation, navigation, session | Compute anything the server decides |

`WsPackets` is deliberately standalone: it duplicates the few types it needs (`MainItem`,
`SupportItem`, ...) rather than importing `Lib`. That is what lets the wire format stay stable while
`Lib` evolves. Keep it that way — and register every duplicated enum in
`RestWs/__tests__/packets/WireEnums.test.ts`, because numeric enums are mutually assignable and a
member reordered in `Lib` would otherwise change the meaning of a value for installed clients
without a single compilation error.

## The interaction model is collectors, not screens

Roughly half the game is not "display data", it is: **the server proposes choices, the player picks
one by its index, the server answers**. A screen built as a passive view of data will be
structurally wrong.

The contract lives in `WsPackets/src/fromServer/collectors/`:

- `data` describes what is proposed, discriminated by `type`
- `reactions[]` lists the choices — **the order is the contract**, answering means sending an index
- `endTime` is an absolute timestamp, so the client can run a countdown without a shared clock
- an unmapped collector arrives under the `unknown` kind rather than being dropped, and **keeps its
  position** in the array

Answering is `ReactionCollectorReactReq { collectorId, reactionIndex }`. The player identity is
never carried by the packet: RestWs takes it from the authenticated connection.

## Recipe: expose a command over WebSocket

Core needs no change at all. Use `/drink` or `/profile` as a working model.

1. `WsPackets/src/fromClient/<Command>Req.ts` — the request, mirroring the fields of the `Lib` request
2. `WsPackets/src/fromServer/<command>/<Command>Res.ts` — the response, mirroring the `Lib` response
3. `RestWs/src/packets/fromClient/translators/<Command>ClientTranslator.ts` — `@fromClientTranslator`
4. `RestWs/src/packets/fromServer/translators/<Command>ServerTranslator.ts` — `@fromServerTranslator`

Watch out for:

- **A packet without a translator is not an exposed command.** `WsPackets` held drink packets for
  months while nothing referenced them, and they silently drifted away from the `Lib` ones. Grep the
  translators, not the packets, to know what a client can actually reach.
- **Error packets are packets too.** A command that can answer `PlayerNotFound` or `NoAvailablePotion`
  needs a translator for each of them, otherwise RestWs silently drops the answer and the app waits
  forever.
- A client asking about itself sends an empty `askedPlayer`; resolve it with `resolveAskedPlayer`.

## Recipe: add a collector family

1. `WsPackets/src/fromServer/collectors/families/<Family>.ts` — augment
   `ReactionCollectorDataPayloads` / `ReactionCollectorReactionPayloads` with `declare module`, and
   export the kinds as `as const satisfies Record<string, ReactionCollector*Kind>`
2. Add one `export *` line in `collectors/index.ts`
3. `RestWs/src/packets/fromServer/collectors/mappings/<Family>Mappings.ts` — declare the mapping with
   `defineReactionMapping` / `defineDataMapping`, passing the **Lib class itself**, not its name
4. Register the mappings in `ReactionCollectorMapper.ts`

Rules that make this safe, do not work around them:

- **Protocol kinds are decoupled from Lib class names.** A published app keeps working when the back
  end renames a class, and the rename breaks the compilation of the mapping file instead.
- **Always import collector types from `collectors/index.ts`.** A `declare module` augmentation only
  applies if its file belongs to the consumer's compilation unit; importing the base module directly
  gives a silently truncated union.
- A mapping may return `null` to decline a payload that does not fit its kind. Prefer that over
  casting a value into a shape it does not have.

## App rules

- **Every string goes through i18n** (`i18n.t`), every emoji through `AppIcons`. Both are downloaded
  at runtime from RestWs, so content ships without a store release.
- **French is the reference, every locale follows.** A key added, edited or removed in `Lang/fr/` is
  added, edited or removed in every other locale in the same pull request, with the same placeholders
  (see `Lang/README.md`, checked by the `Translations` workflow).
- **A language change redraws the screens.** The React Compiler keeps what `i18n.t` returned: whoever draws texts
  outside `AuthenticatedContent` or the login screen takes `useLanguage()` as its key. Providers (session, cache, open
  questions) stay above that key, or the game under way would be lost; they hold data, never translated texts.
- Screens must not call `WebSocketClient.getInstance()` directly. Go through the data layer, so a
  screen can be rendered and tested without a socket.
- `App/.env` is gitignored and machine-specific. On a physical device, use the LAN IP, not
  `localhost` — including in the Keycloak URL, since the login page opens on the device.
- **The React Compiler memoizes every component** (`experiments.reactCompiler`). A value read during
  render from outside props, state, context or hooks is frozen until those inputs change: never call
  `Date.now()` during render, even inside a helper — take the time from `useCurrentTime` and pass it
  down — and never hand out a stable function that reads a mutable store (`isAnswerPending` gets a new
  identity with each collectors snapshot for this reason).
- **Animate with the native driver**: transforms and opacity only. To fill a bar, slide a full-width
  fill inside an `overflow: hidden` track (see `RoadTrack`) rather than animating a width.
  `App/modules/smooth-animations` makes iOS run them at the full rate of the screen, which React Native does not ask for.
- **An animation inside a window starts from its `onShow`**, never on mount: a `NativeWindow` waits for its turn, and
  the beginning would play unseen.
- **A spring that carries buttons into place sets `restDisplacementThreshold` and `restSpeedThreshold`**: until a native
  animation ends, a press is measured where it started, and dropped as soon as the finger moves. By default a spring ends
  about a second after it looks still.
- **Every sound goes through `Sounds.play`** (`src/audio`), next to the vibration it goes with, and only for what the player
  does or what happens to them. The files are never edited: change `App/scripts/sounds` or `App/scripts/music` and run it.
  Whatever has a pitch over the music is a D, an E or an A, the only notes they all share; a tune of its own (celebration, victory,
  defeat) needs a low share in `MUSIC_SHARES`. The shared blocks are already heard (a press, a
  choice, a sheet, a journal entry, a refusal): a new screen adds nothing, and gives a `Toast` or `JournalEntry` a `sound` only for what matters.
- **To lead to the adventure, navigate to `ADVENTURE_HOME`**, not `/`: a tool left open over it is put away.

## The design grammar

Every screen is written with the blocks of `App/src/design/Sections.tsx`. Do not re-implement them
locally: a screen that declares its own `standing`, `entry` or dark-banner styles is a bug.

| Block | Use |
| --- | --- |
| `Standing` | the identity banner opening a screen: emblem, caption, title, subtitle |
| `Figures` | a bordered row of headline numbers, unit emoji included |
| `ActionBanner` | the one main action, as a dark pressable bar; `quiet` for a second one beside it |
| `Notice` | what the player must see before acting (danger, debt), where a `StoryNote` would be skipped |
| `LockHint` | the single line saying why something is closed |
| `ExpandableList` / `ExpandableEntry` | any list whose items have details |
| `ActionStack` | the actions a page offers under a list, spaced from it as a sheet would space them |
| `SwitchRow` / `ChoiceRow` | a setting in a list: on/off (the whole row toggles), or one option among a few with its name above |

Rules that decide the rest:

- **A disabled control says why, before being pressed — and the reason is never folded away.**
  `ActionBanner` takes a `Lock`, not a boolean, so greying out without explaining is impossible.
  Quick-action tiles get a `LockHint` underneath. When the action sits inside a collapsed
  `ExpandableEntry`, the refusal belongs on the **closed row**, as its `caption`: a reason the player
  must expand to read does not exist. Dimming a row without writing why on that row is the same bug.
  Never make the player tap to discover a refusal the screen already knew about.
  One exception, decided by the owner: while the player is knocked out, the closed tabs are only dimmed
  and say why on a press (`KnockedOutToast`), since the page in front already tells they are down.
- **No modal on top of a modal.** A choice that needs confirming is confirmed *in place* — expand the
  row and put the confirm button inside it. A second window to validate the first one is a reject.
- **Cancelling is not an event.** Backing out of a menu closes it, silently. No confirmation before,
  no acknowledgement after: the player knows what they just did. Drop the server's `cancelled`
  outcome rather than rendering it.
- **Game emojis for the things of the game** (`AppIcons`, `TwemojiIcon`, `UnitIcon`), **line icons
  for interface actions and states** (`FightIcons`: chevron, arrow, alert, clock). A gauge of the
  game (energy, health, experience) wears the emoji of its unit, the same on every screen, never a line lookalike.
- **An accent written as text uses its ink** (`goldInk`, `redInk`, `greenInk`, `blueInk`): the plain `gold`, `red`,
  `green` and `blue` fill bars and icons and are too pale to read small. A second line on a dark banner is `mutedOnInk`.
- **A block starts where the title does.** `Figures`, `Note` and `Standing` read the surface they are laid on
  (`Surface.tsx`) and add a margin only inside a card: a new container that runs to its edges wraps its children
  in `SurfaceProvider`.
- **The tab bar floats over the page.** `Screen` keeps room for it (`useTabBarSpace`); a tab page that scrolls
  without `Screen` must do the same.
- **Numbers are `tabular-nums`**, bounded values are `FightGauge`, and a screen declares no colour or
  spacing of its own: it composes `Theme`.

## Screen formats

`App/docs/adr/0001-formats-ecran.html` is the decision record for how a screen is displayed. The app
has **8 formats** — tab home, toast, bottom sheet, journal, celebration, page, full screen, page state —
each carried by one primitive (`BottomSheet`/`QuestionSheet`, `FullScreen`, `Page`, `Toast`,
`JournalEntry`, `CelebrationModal`...). Open the ADR before adding or reworking a screen.

- **A tablet uses the same formats**, placed by `useLayout()` (`src/design/Layout.ts`): tabs on the side
  (`SideRail`), then two pages side by side (`SplitView`, `TabStack`). A page that opens another one goes
  through them, and turning the tablet keeps the page open.
- **Pick the format with the ADR's decision tree** and stay within its budget. Never open a window by
  hand: ESLint rejects `Modal` and `Alert` from `react-native`, and `SheetModal`/`ModalSurface`, outside
  the primitives. Inside `src/design`, every native window goes through `NativeWindow`: iOS loses a window
  presented while another one appears or leaves, or while the app wakes up from a notification, and leaves
  an invisible layer that swallows every touch.
- **A screen that is added or changes format updates the ADR in the same pull request**: its row in
  "Écran par écran", with the reason. A need no format covers is argued in the ADR first, then built as
  a primitive in `src/design` — never as a one-off screen.
- A blocking full screen (`FULL_SCREEN_KINDS.BLOCKING`) is for what the player must not ignore or
  leave mid-way (fight, found item, expedition loot). A place the player stays in (a city) keeps the
  tab bar.
- A bottom sheet opens over a full screen in one case only: confirming that the pet stays home
  (`StayAtHome` in `PetExpeditionCollector`), since leaving the list costs love. The answer waits for the
  sheet to be put away (`useAfterDismissal`), or iOS loses the next window.

## Before opening a pull request

```bash
cd WsPackets && pnpm tsc && pnpm eslint
cd ../RestWs  && pnpm tsc && pnpm eslint && pnpm test
cd ../Lib     && pnpm tsc && pnpm eslint && pnpm test
cd ../App     && npx tsc --noEmit && pnpm lint
```

Never chain a linter into a pipe before `&&`: the shell reports the exit code of the pipe, not of the
linter, and broken lint gets committed.

## Verified pitfalls

- `makeFromServerPacket` uses `Object.assign`, so passing an explicitly `undefined` field **erases the
  class default**. Use a conditional spread instead of `field: maybeUndefined`.
- Core bounds-checks a reaction index but does not check that it is a whole number. Validate at the
  RestWs boundary, which is the only place that sees untrusted input.
- Translators are discovered by scanning `dist/`, so a translator that compiles may still not be
  registered. Starting RestWs and reading the `Registered` log lines is the only way to know.
- Packets are serialised twice, over MQTT then over the socket. Class instances arrive as plain
  objects; never rely on a prototype, a method or a getter surviving the trip.
- Core is reached through MQTT with a topic prefix: `RestWs/config/config.toml` and
  `Core/config/config.toml` must declare the **same** prefix, or no message ever crosses.

## For AI agents

- Do not add a field, a screen or a helper "for later". If nothing consumes it, it is dead code.
- Do not mock a data shape from imagination. Open the matching packet in `Lib/src/packets/` first.
- Do not declare a protocol change done before checking that the packet actually reaches the other
  side. Compiling and passing unit tests proves the contract, not the wiring.
- When an issue's scope conflicts with a tempting refactor in `Core` or `Lib`, keep the scope and
  report the refactor. A protocol pull request that rewrites item typing will not be reviewable.
