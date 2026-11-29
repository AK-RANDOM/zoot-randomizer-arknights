# Architecture

## Goals

- Windows-first Electron desktop application.
- Standard squad generation and Draft gameplay work completely offline once operator data/assets are present.
- Operator data and artwork have bundled fallbacks and can be updated independently from application releases.
- Draft behavior is defined by Rulebooks; Standard Draft is the simplest built-in Rulebook, not a separate execution engine.
- Persistent renderer state has one versioned migration boundary.
- The renderer never receives unrestricted Node.js or filesystem access.

## Process boundaries

### Main process

`src/main` owns native desktop capabilities:

- Electron window lifecycle.
- Filesystem/application-data access.
- Runtime operator-data activation, staging, and rollback.
- Operator avatar/portrait synchronization.
- Network-backed update checks and downloads.
- IPC handlers exposed to the renderer through preload.

Renderer-supplied IPC arguments are validated in the main process before service calls. External window requests are denied inside Electron; only explicit `http:` and `https:` URLs may be handed to `shell.openExternal()`.

### Preload

`src/preload/index.ts` is the only bridge between renderer code and Electron/native APIs. It exposes the narrow `DesktopApi` contract from `src/shared/desktop.ts`.

IPC channel names are centralized in `src/shared/desktopIpc.ts` and shared by main and preload instead of duplicating string literals.

### Renderer

The React renderer depends on shared domain modules and the preload API, not on Electron or Node built-ins.

`App.tsx` is primarily the application shell, shared high-level state, navigation, and feature composition:

```text
App
├─ StandardSquadFeature
├─ DraftPanel
├─ GlobalPoolFeature
├─ DraftRulebookPanel
└─ OptionsPanel
```

Feature ownership is intentionally local:

- `StandardSquadFeature` owns Standard Squad generation, slot editing, confirmations, and user squad preset management.
- `DraftPanel` owns Draft Rulebook selection and Draft session presentation; `useDraftSession` owns Draft session state.
- `GlobalPoolFeature` owns operator-eligibility/filter orchestration and pool presentation.
- `DraftRulebookPanel` composes Rulebook authoring sections around `useDraftRulebookLibrary`.
- `useOperatorDataset` owns renderer-side dataset loading, localization, update checks, and update installation orchestration.

### Shared domain

`src/shared` contains framework-independent types and domain logic. It must remain usable by unit tests without Electron.

Notable boundaries include:

- `draft/*` — Draft session/actions/economy/offers/configuration engine.
- `rulebook/*` — Draft Rulebook schema/domain internals.
- `draftRulebook.ts` — stable public Rulebook facade.
- `draftRulebookExecution.ts` — resolves a selected Rulebook into the effective runtime inputs.
- `operatorDataPipeline.ts` — shared Node-compatible operator-data source/build pipeline.
- `desktopIpc.ts` — IPC channel contract and main-boundary validators.

## Draft execution

All Draft sessions use one execution path:

```text
Selected Draft Rulebook
        ↓
resolveDraftRulebookExecution()
        ↓
effective pool + configuration + interactions + identity
        ↓
useDraftSession()
        ↓
DraftSessionView
```

`STANDARD_DRAFT_RULEBOOK` goes through this same path. Built-in, local, and imported Rulebooks differ only by declarative Rulebook data.

The execution identity includes the Rulebook execution identity, effective operator pool, and target squad size. Changing any of those resets the Draft session rather than allowing stale state to cross configurations.

### Rulebook pool sources

Rulebooks support three pool sources:

- **Inherit Global Pool** — uses the already-resolved app-wide Global Pool.
- **Global Pool + Rulebook Restrictions** — can only restrict the current Global Pool.
- **Rulebook Pool** — resolves eligibility from the installed dataset and intentionally ignores Global Pool exclusions.

### Rulebook domain organization

`src/shared/rulebook/` separates the Rulebook domain into semantic modules:

```text
rulebook/
├─ types.ts
├─ defaults.ts
├─ validation.ts
├─ serialization.ts
├─ selectors.ts
├─ resolution.ts
└─ migrations.ts
```

`draftRulebook.ts` re-exports the stable public API so consumers do not depend on internal file layout.

Selector semantics are centralized in `rulebook/selectors.ts`. Runtime matching, editor selector catalogs/defaults, structural selector validation, and portability reference inspection use the same selector knowledge.

Schema migrations are explicit in `rulebook/migrations.ts`. Schema v1 is currently the portable format; future schema changes should add a migration from the previous version rather than embedding ad-hoc migration behavior in import/UI code.

## Rulebook authoring

Renderer Rulebook authoring is split into a controller plus focused sections:

```text
DraftRulebookPanel
├─ useDraftRulebookLibrary
├─ DraftRulebookLibrary
├─ DraftRulebookIdentifierEditor
├─ DraftRulebookGeneralRulesEditor
├─ DraftRulebookPoolEditor
├─ DraftRulebookOverridesEditor
└─ DraftRulebookInteractionsEditor
```

The library controller owns selection, create/duplicate/delete, import compatibility handling, and editor updates. Domain-specific selector/cost/interaction behavior stays in shared/domain helpers rather than being reimplemented by each editor section.

## Renderer persistence

`src/renderer/src/rendererPersistence.ts` is the single versioned renderer persistence boundary. It owns normalization/default handling and migration from the earlier fragmented local-storage keys.

The persisted root includes:

- Operator preferences.
- User squad presets.
- Versioned Standard, finalized Draft, and IS Opening result history.
- Dismissed warning flags.
- Selected Draft Rulebook.
- Race exclusions.
- Artwork preference.
- Draft Rulebook library entries.

Rulebook library metadata is stored beside each document:

```text
RulebookLibraryEntry
├─ document
├─ origin: built-in | local | imported
└─ editor metadata
```

Editor persistence validity is deliberately separate from execution/export validity. A temporarily invalid in-progress Rulebook remains persisted so an unfinished edit survives reload; execution and export remain blocked until `validateDraftRulebook()` succeeds. Structurally corrupted storage that the editor cannot render safely is rejected during persistence normalization.

Standard results are captured only after successful generation by `StandardSquadHistoryRecorder`. Full rolls start a new run; slot and batch rerolls replace that run's latest result and increment its reroll count. Clearing a squad or unmounting Standard ends tracking without deleting history. Keep controls do not write history. The current Standard UI has no manual replacement action; the recorder supports an explicit edit capture for a future caller without adding one here.

History v1 keeps the latest 20 entries per mode, ordered by run creation time. Each entry owns a JSON snapshot of ordered members with fallback names/class/rarity, effective pool IDs, setup name, app/data provenance, and account/Curate eligibility settings. Standard snapshots also retain user constraints and Keep protection. Chain entries include exhaustion and retain the chain's original data/eligibility context. Snapshots describe the latest result, not every earlier reroll, and do not promise deterministic replay.

`useDraftSession` sends successful starts and all terminal transitions to `DraftSquadHistoryRecorder`. The recorder freezes the Rulebook, resolved configuration, pool labels and provenance at start, then writes once at automatic completion or manual finalization. Resetting or abandoning an active Draft writes nothing. Finalized entries include partial/empty rosters, final economy/capacity/completion reason, and the complete offer/action log. Capture occurs in committed event handlers rather than state updater functions or render effects, so React rerenders do not duplicate entries.

`SquadHistoryFeature` is its own Dispatch tab, filtered to Standard, Draft, or IS Opening. It shows a simple list of squad cards with a setup label, timestamp, operator thumbnails, and the existing text/PNG share button on each card. There is no selection/detail pane, constraints list, or action log in this browser. Stored names, classes and rarities override current labels; current metadata supplies artwork only, with synthetic fallback operators when IDs are missing. No browsing or sharing action mutates an active squad.

`ISOpeningSquadHistoryRecorder` stores successful complete openings, including temporary recruits and the theme/squad/voucher/Hope share context. The difficulty label remains optional in stored snapshots for compatibility and is not displayed in history. IS history cards show the rolled squad icon, voucher-set card, then the three operators, and display starting Hope. History cards wrap at a compact width. Full rolls create entries; completed manual selections and slot rerolls update the current entry. Randomize All captures the newly chosen squad and vouchers directly rather than reading stale React state. Clear resets tracking without deleting entries. All four construction modes share the same toolbar Clear control. Draft reset never finalizes an unfinished run; Garrison preserves the stage table and supports undo.

History uses the existing renderer root with its own nested schema version. Older roots default to empty history; malformed entries are rejected individually without checking against the currently installed operator dataset. There is no active-run restoration. Storage failure follows the existing best-effort persistence behavior and cannot prevent squad generation. Browser and Windows storage remain independent.

## Operator data lifecycle

One source-selected, validated package contains the roster and ten CN/Global × EN/JP/KR/TW/CN Garrison catalogs. Windows and website builds embed the exact package selected in `dataPackagePin.ts`, plus application/data provenance. `npm run data:update` installs that immutable selection and prepares UI icons; it does not rebuild metadata from moving upstream sources.

At runtime, `dataPackageClient.ts` owns the roster and catalogs together. It reads valid local data without source-table requests, checks a preview or production pointer on request, and validates the complete gzip artifact before saving/activating it. Shared pure validation plus WebCrypto checks identity, compatibility, every payload hash and content. Failed updates retain the active package; corrupt current caches can recover from the previous package or the bundle.

Windows `dataPackageRepository.ts` stages/flushes/renames a complete current/previous record on the configured user-data volume. Browser `browserDataPackage.ts` commits that record atomically in a separate IndexedDB database. Newer legacy Windows metadata stays a labelled read-only bridge until a complete package replaces it; user preferences, account snapshots, Rulebooks and saved Garrisons are untouched. `operatorDataService.ts` and `garrisonEventCatalogService.ts` delegate metadata reads to the same client. Artwork remains independently cached/downloaded.

`dataPackageProducer.ts` alone fetches and normalizes metadata using pinned shared inputs from `dataPackageInputs.ts`. It reuses `operatorDataPipeline.ts`, existing localization/catalog helpers and the maintained `dataCorrections.ts` registry. `build-data-package.mts` supports live capture and network-forbidden replay from frozen evidence. Producer inputs are separate from the small client artifact.

`dataPackageDistribution.ts` validates immutable artifact publication and channel advancement/rollback. The build installer consumes an exact source pin; application readers follow their build-selected channel only for manual updates. Source evidence stays archived with each immutable version. Metadata identity has no artwork-provider revision dependency.

See [DATA_PACKAGE.md](DATA_PACKAGE.md), [DATA_PACKAGE_PRODUCER.md](DATA_PACKAGE_PRODUCER.md), [DATA_PACKAGE_DELIVERY.md](DATA_PACKAGE_DELIVERY.md) and [DATA_PACKAGE_READERS.md](DATA_PACKAGE_READERS.md) for contracts and verification. M1–M4 are locally implemented; the initial preview artifact is published separately. Application main/production promotion remains unperformed.

## Styling organization

Renderer styles are organized by semantic responsibility rather than implementation iteration:

- `styles.css` — base renderer/application styles.
- `DraftPanel.css` — Draft session presentation.
- `GlobalPoolFeature.css` — release/source/global-pool controls.
- `StandardSquadFeature.css` — Standard Squad/preset/slot editor controls.
- `PresentationPreferences.css` — portrait presentation and display-option styling.
- `RendererTheme.css` — shared rarity/theme and final layout refinements.
- `OperatorFilters.css` — subclass/race/faction filter UI.
- Component-specific styles remain with their corresponding feature where appropriate.

New styling should be added to the semantic feature/component owner rather than creating chronology-based `iteration*.css` files.

## Security baseline

The Electron window keeps these settings intact:

- `contextIsolation: true`
- `nodeIntegration: false`
- `sandbox: true`

Additional boundary rules:

- Main/preload use the shared IPC channel contract.
- Main-process IPC handlers validate renderer-supplied identifiers/enums before service calls.
- Renderer code has no arbitrary filesystem access.
- Renderer-created windows are denied.
- `shell.openExternal()` is limited to `http:` and `https:` URLs.

## Testing and change boundaries

Pure domain logic belongs under `src/shared` so it can be exercised without Electron. Refactors should preserve public facades and behavior while moving ownership boundaries; schema or gameplay behavior changes should be deliberate, separately reviewed changes rather than incidental consequences of file movement.
