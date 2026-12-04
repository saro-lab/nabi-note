# Public API reference

Import the public package subpaths below.

## Package subpaths

| Import | Runtime values |
| --- | --- |
| `nabi-note` | Full root API below |
| `nabi-note/ssr` | DOM-free rendering and toolbar HTML; see `ssr.md` |
| `nabi-note/viewer` | Reader behavior; see `viewer-diff.md` |
| `nabi-note/diff` | Document diff; see `viewer-diff.md` |
| `nabi-note/merge` | Three-way merge model, session, and editable UI; see `merge.md` |
| `nabi-note/nabi.css` | Bundled stylesheet |
| `nabi-note/icons/*` | Packaged SVG assets, including dark variants |
| `nabi-note/package.json` | Package metadata |

## Assembly

```ts
function makeRegistry(
  wings: readonly Wing[],
  extra?: { ioFilters?: readonly IoFilter[] },
): Registry;

function createNabiWith(
  wings: readonly Wing[] | { build(): readonly Wing[] },
  extra?: AssemblyOptions,
): { readonly nabi: Nabi; readonly registry: Registry };
```

The assembly options are the public `NabiOptions` plus optional registry `ioFilters`. Internal parser, environment, command, builder, and claim capabilities cannot be supplied through this public wrapper, including from untyped JavaScript.

`Registry` exposes:

```ts
interface Registry {
  readonly wings: readonly Wing[];
  readonly env: EditEnv;
  readonly builders: HtmlBuilders;
  readonly commands: Readonly<Record<string, Command>>;
  readonly claim: unknown; // package import capability; do not call directly
  readonly inputRules: readonly RegisteredRule[];
  readonly attaches: readonly Attach[];
  readonly escapes: ReadonlyMap<string, readonly string[]>;
  readonly doubles: ReadonlyMap<string, string>;
  readonly ioFilters: readonly IoFilter[];
  readonly mdBuilders: MdBuilders;
  ownerOf(typeW: string): Wing | null;
  wingOf(w: string): Wing | null;
}
```

## Editor

```ts
interface NabiOptions {
  readonly doc?: unknown;
  readonly allowLocalUrls?: boolean;
  readonly ask?: Partial<Ask>;
  readonly toast?: Toast;
  readonly toastMs?: number;  // default 1000
  readonly toastMax?: number; // default 3
  readonly onError?: (error: unknown) => void;
  readonly undoLimit?: number;    // default 200; positive integer
  readonly typingMergeMs?: number; // default 1000; 0 disables merging
  readonly locale?: LocaleInput;   // default en
}
```

`undoLimit` must be an integer of 1 or greater. `typingMergeMs` must be a finite non-negative number. Invalid values throw during editor creation. Command, repair, and normalization failures return `false` and are reported through `onError`. Exceptions from `onError` and individual listeners are isolated from editor state and other listeners.

Application-level `Nabi` methods:

| Member | Contract |
| --- | --- |
| `sessionId` | Stable ID for this editor instance |
| `getJson()` | Serializable normalized tree without internal fields |
| `setJson(value)` | Load, normalize, return success |
| `getHtml()` | Published HTML |
| `getEditorHtml()` | Editing/hydration HTML; never store |
| `setHtml(html)` | Import HTML, return success |
| `applyCommand(name, args?, by?)` | Apply registered command; `by` is `keyboard|pointer` |
| `select(selection)` | Clone, normalize, and set a valid selection |
| `getSelection()` | Fresh deeply frozen selection snapshot |
| `undo()`, `redo()` | Return whether state changed |
| `group(fn)` | One undo group |
| `onChange(fn)` | Subscribe; returns unsubscribe |
| `isChanged()` | Compare with saved baseline |

The public `Nabi` facade contains no `$`-prefixed integration members. Package mounts use package-private capabilities. A wing attachment receives only its declared `AttachHost` capabilities: `root`, `nabi`, `doc()`, `env`, `pathOfKey()`, and transactional `onDispose()`.

```ts
interface Ask {
  message(text: string): void;
  confirm(text: string): boolean | Promise<boolean>;
  choose?(
    question: string,
    options: readonly { label: string; icon?: string }[],
  ): number | Promise<number>;
}

type ToastLevel = 'info' | 'warn' | 'error';
type Toast = (level: ToastLevel, message: string, ms?: number) => void;
```

`silentAsk` is the no-UI implementation. Missing partial ask members fall back to nonblocking defaults: messages may use the core toast, confirmation is false, and choice selects the first candidate when no choose sink is bound.

## Surface

```ts
type PasteUrlHandler = (
  url: string,
  isSameOrigin: boolean,
  path: string,
) => string | null | void | Promise<string | null | void>;

interface SurfaceOptions {
  readonly nabi: Nabi;
  readonly registry: Registry;
  readonly root: HTMLElement;
  readonly hydrate?: boolean;
  readonly allowLocalUrls?: boolean;
  readonly locale?: LocaleInput;
  readonly placeholder?: string;
  readonly ioFilters?: readonly IoFilter[];
  readonly onPasteUrl?: PasteUrlHandler;
  readonly fileSink?: (files: readonly File[]) => void;
  readonly doubleEnterMs?: number;      // default 180; explicit value also sets double-Esc
  readonly correctionDeferMs?: number; // default 80
}

interface Surface {
  readonly actions: SurfaceActions;
  readonly port: EditSurfacePort;
  focus(): void;
  redrawAll(): void;
  unmount(): void;
}

function mountSurface(options: SurfaceOptions): Surface;
```

`onPasteUrl` chooses the display text when the complete trimmed plain clipboard text is a valid HTTP(S) URL. The arguments are the original trimmed URL, whether its origin matches `root.ownerDocument.defaultView.location.origin`, and `pathname + search + hash` (at least `/`). A non-whitespace string is used verbatim as plain text; no callback, blank/non-string results, throws, and rejected promises retain the original URL. The validated link address never changes. Errors are reported through `NabiOptions.onError`.

Asynchronous callbacks insert the URL link immediately and update only its display text when a valid result arrives. Other typing can continue. Edited or deleted target links, document replacement, and surface unmounting invalidate late updates. Valid internal clipboard data takes priority; code blocks and editors without a registered link wing skip this callback. See `io-security.md#pasted-url-links`.

Each active surface owns one root. Active mount roots must not be the same node or overlap as ancestors and descendants. An overlapping mount throws immediately; separate, non-overlapping roots in the same document are supported. After the owning mount unmounts, a previously overlapping root can be mounted. Root attributes, classes, and style properties use compare-and-restore teardown, so a host change made while mounted is not overwritten. `unmount()` leaves the latest canonical read-only HTML body and removes editor-only DOM.

`SurfaceActions`: `enter`, `shiftEnter`, `tab`, `backspace`, `deleteForward`, `arrow`, `selectAll`, `escapeKey`, `breakDouble`, `afterSpace`, and `dropcapBelow`.

At the start of a paragraph, `backspace` merges with a non-empty previous paragraph and keeps the previous paragraph attributes. If the previous paragraph is empty, it removes only that empty paragraph and preserves the current paragraph and its attributes.

`EditSurfacePort`: `focus`, `readCaret`, `writeCaret`, `onInput`, and `caretRect`.

## File, upload, and history mounts

```ts
function browserFileStore(
  owner: Document,
  accept?: readonly string[],
): FileStore;

function mountFile(options: FileMountOptions): FileMount;
```

```ts
interface FileStore {
  save(file: NabiFileText): void | PromiseLike<void>;
  open(signal?: AbortSignal): PromiseLike<NabiFileText | null>;
}
```

`FileMountOptions`: `nabi`, `store`, `registry`, optional `ioFilters`, `parse`, `allowLocalUrls`, `name`, `discardMessage`, `locale`, and `onError`.

`FileMount`: `save(name?)`, `saveAs(id, name?)`, `formats()`, `open()`, and `unmount()`.

The optional open signal lets picker-backed stores clean up immediately when an open is superseded or the mount unmounts. Save completion accepts cross-realm thenables, not only native `Promise` instances.

```ts
type Uploader = (
  task: UploadTask,
) => { readonly uri: string } | null |
     Promise<{ readonly uri: string } | null>;

function mountUpload(options: UploadOptions): UploadMount;
```

`UploadOptions` contains `nabi`, `uploader`, optional `root`, limits `extensions|maxFileSize|maxTotalSize`, lifecycle callbacks `onStart|onProgress|onSettle|onDone|onReject`, and locale/translator. `UploadMount`: `take`, `isRunning`, `cancel`, `unmount`.

`onDone?: (result: { committed: number; cancelled: boolean }) => void` reports actual insertion after the command attempt. A rejected commit reports zero even when files uploaded successfully. The batch retains its starting selection; document edits or replacement before insertion cancel with `{ committed: 0, cancelled: true }`, while selection-only moves restore that starting target. See `io-security.md` for file-picker and placeholder behavior.

```ts
function browserHistoryStorage(
  view: { localStorage?: Storage } | null | undefined,
): HistoryStorage | null;

function mountLocalHistory(options: HistoryMountOptions): HistoryMount;
```

`HistoryMountOptions`: `nabi`, `storage`, optional `limit`, `minIntervalMs`, `now`. `HistoryMount`: `snapshot`, `alive`, `list`, `restore`, `forget`, `remove`, `clear`, `sessionId`, `ask`, `toast`, `unmount`.

File/history utility exports:

- `NABI_VERSION`, `NABI_FILE_VERSION`, `NABI_FILE_EXTENSION`;
- `writeNabiFile`, `readNabiFile`, `isNabiFile`, `defaultFileName`, `today`;
- `HISTORY_KEY`, `HISTORY_LIMIT`, `HISTORY_CREATED_GAP`;
- `readHistory`, `writeHistory`, `removeHistory`, `clearHistory`, `historyStorageAlive`, `historyView`, `showsCreated`, `summarize`, `exactTime`;
- `readExtensions`, `acceptFiles`, `extensionOf`, `formatBytes`, `isImageFile`.

## UI mounts

| Function | Required options | Result |
| --- | --- | --- |
| `mountToolbar` | `nabi, registry, root` | `Toolbar { buttons, refresh, unmount }` |
| `mountContextToolbar` | `nabi, registry, root` | groups/buttons plus refresh/unmount |
| `mountHints` | `toolbar, root` | active/hide/unmount |
| `mountPickedMark` | `nabi, surface` | refresh/unmount |
| `mountSticky` | `root, surface` | aim/unmount |
| `mountViewTools` | `nabi, surface, root, container` | buttons/unmount |
| `mountUploadView` | `nabi, surface` | start/progress/settle/done/unmount |

Important optional toolbar inputs: `surface`, `locale`, `translator`, `groups`, `layout`, `quick`, `panels`, `settle`, `onFiles`, `onHost`, `file`, and `accelerators`.

`groups?: readonly string[]` orders wing groups. The default is `heading`, `font`, `emphasis`, `script`, `color`, `clear`, `align`, `list`, `link`, `media`, `structure`, `container`, `file`. Unlisted groups follow the configured groups, and buttons within a group keep registration order. The expanded main toolbar and full Tools palette separate visible groups with decorative vertical lines; object property groups use the same separators while keeping their selection-based order. The mobile quick row retains its configured priority and has no group separators. Pass the same `groups` to SSR rendering and mounting.

`ToolbarOptions.layout?: 'compact' | 'wrap'` defaults to `'compact'`. `quick?: readonly string[]` defaults to `['b', 'i', 'tc', 'fs']` and identifies `ToolbarSlot.name` values in priority order. The default layout shows every available main-toolbar command on desktop, wrapping like fullscreen. Below `--nabi-mobile-breakpoint`, based on viewport width rather than editor width, it uses one mobile main-toolbar row and keeps overflow commands in the full Tools palette. `quick` configures only that mobile row. The palette displays available commands together in their original wing groups, without category tabs. `layout: 'wrap'` keeps the previous explicit main-toolbar layout. Toolbar buttons use `2rem` and icons use `.875rem` on desktop and mobile; see `styling.md` for dimensions and fullscreen behavior.

A context toolbar mounted for the same `nabi` joins the default layout and automatically shows available property controls in its dedicated root below the main toolbar. The property row takes up layout space, wraps on desktop and mobile, and moves with the main toolbar inside their shared `.nabi-toolbar` wrapper. Mobile quick actions remain in the main row; desktop shows all available commands. There is no Object properties entry button or back-to-tools button; their `toolsContext` and `toolsBack` locale keys are removed. `ContextToolbarOptions` has no `layout` option; standalone context toolbars retain their previous placement with the shared smaller controls. Preview/fullscreen buttons from `mountViewTools()` stay visible in the main toolbar when its `container` is the same `.nabi-toolbar` wrapper, subject to `showPreview` and `showFullscreen`. The mobile full palette contains registered wing buttons only, without duplicate view controls or added undo/redo buttons. The main toolbar also adds no undo/redo buttons; editor undo/redo APIs and shortcuts are unchanged.

When several compact toolbars share one `nabi`, the most recently mounted toolbar connects to the most recently mounted context toolbar for styling and mobile hosted property prompts. The context root stays in its original DOM location; use sibling roots in the same toolbar wrapper to keep them together. Earlier toolbars retain their own viewport-appropriate commands and mobile Tools palettes. Unmounting the current host restores the previous connection.

`Toolbar.buttons` includes commands in a closed Tools palette. `ToolbarButton.el.hidden` describes current selection validity, not overflow placement; an ancestor hides commands that are currently offscreen. Registered accelerators remain available for valid overflow commands. See `styling.md` for top sticky placement, dimensions, and keyboard behavior.

`mountHints()` retains its public name and enables double-Shift entry into keyboard navigation. In mobile compact layout outside fullscreen this opens the full Tools palette; on desktop, in fullscreen, or in `wrap` layout it focuses the first available visible toolbar button. Tab/Shift+Tab cycle group starts, Left/Right cycle icons, Up/Down choose the nearest column in adjacent rendered rows, Enter/Space activate, and Escape returns to editing. Inputs and editable fields retain their normal key behavior, and events already handled by specialized pickers are not intercepted. On desktop and mobile, commands in an open non-input palette retain palette focus. Letter badges and letter-based command lookup are removed. The legacy `shortcut` declaration remains validated compatibility metadata; `accelerator` and `doubleKeys` keep their separate behavior.

`Hints.active()` reflects the open mobile compact panel, including pointer-opened panels, or the active keyboard session for expanded desktop, fullscreen, and `wrap` layouts. `Hints.hide()` closes that interaction and restores surface focus. Outside interaction and unmounting close without focus restoration. See `styling.md` for navigation scope and IME handling.

`ToolbarButton.press(by?: 'keyboard' | 'pointer')` defaults to `'keyboard'` and returns whether the action reached a command, panel, or host handler. Pass `'pointer'` when forwarding a pointer action through a custom control. `accelerate()` uses the button's accelerator-specific action when one is declared.

### Host-rendered toolbar panels

`ToolbarOptions.panels?: Readonly<Record<string, ToolbarPanelRenderer | ToolbarPanelOptions>>` replaces a tool's normal action with host-rendered panel content. Keys are `ToolbarSlot.name` values, such as `img` or a named button's `wing:name`. Omitted slots keep their normal behavior. The override applies to toolbar and palette buttons, `ToolbarButton.press()`, and the default accelerator action. A separate `WingButton.accelerated` declaration retains its explicit action. This is a browser mount option, not an option for `renderToolbarHtml()` or the image wing factory.

```ts
interface ToolbarPanelContext {
  readonly root: HTMLElement;
  readonly anchor: HTMLElement;
  readonly nabi: Nabi;
  readonly translator: Translator;
  readonly signal: AbortSignal;
  close(): void;
  reposition(): void;
  run(command: string, args?: CommandArgs, by?: CommandHand): boolean;
  insertImage(src: string, by?: CommandHand): boolean;
  onDispose(dispose: () => void): void;
}

type ToolbarPanelRenderer = (context: ToolbarPanelContext) => void | (() => void);

interface ToolbarPanelOptions {
  readonly mode: 'modal' | 'inline';
  readonly render: ToolbarPanelRenderer;
}
```

An object entry selects `mode: 'modal'` for a centered window over a full-page translucent backdrop at every width, or `mode: 'inline'` for an anchored desktop panel and a fullscreen mobile dialog. Mobile uses viewport width below `--nabi-mobile-breakpoint`, even in a narrow desktop editor or editor fullscreen. An inline panel closes when it crosses the mobile breakpoint; reopen to use the new presentation. Both modes start with an empty content root: no title, close button, URL field, or submit button is generated. Connect host controls to `close()` and `insertImage(src, by?)`. Modal presentations contain focus, make the background inert, and follow the visual viewport when a keyboard changes the available area. A function entry keeps its previous floating/hosted placement.

The renderer synchronously adds arbitrary host UI inside its dedicated `root`; it must not return a promise. The package owns the outer panel, its placement, focus, Escape/outside closing, and responsive teardown. Use `signal` for asynchronous work started by the renderer. Content resize triggers repositioning when `ResizeObserver` is available; call `reposition()` when an explicit refresh is needed. Do not replace the toolbar mount root or move the outer panel.

Return a disposer for normal teardown, or call `onDispose()` immediately after side effects that need cleanup even if rendering later throws. Each registered function runs once, including when the same function is both registered and returned. Registering after closure disposes immediately. Closing the panel, opening another tool, changing compact/expanded mode, or unmounting aborts `signal` and runs cleanup. Renderer errors close the panel before being rethrown; cleanup failures are isolated.

`insertImage(src, by?)` is a shortcut for `run('insertImage', { src }, by)` and shares its return value, one-shot behavior, URL validation, and saved-selection checks. Use `run()` directly for additional command arguments such as image width.

`run()` closes the panel, restores surface focus and the selection captured at opening, then calls `nabi.applyCommand()`. It is one-shot even if the command fails. `by` defaults to `'keyboard'`; pass `'pointer'` when forwarding a pointer choice. A closed panel, an inactive toolbar, or any document edit or replacement since opening returns `false` without applying the command. Editing and then undoing still invalidates the target and reports a localized warning; selection-only changes can be restored, including the original cell or float selection. Check the return value if the host needs to report that a choice was not inserted. Native URL validation still applies, and this hook does not upload files. See `quickstart-npm.md` for an image-picker example.

### Mount ownership and overlays

Surface, toolbar, context-toolbar, and standalone-diff mounts require distinct dedicated roots. Do not place arbitrary host-owned child DOM inside those roots. A toolbar may instead receive matching direct groups produced by `renderToolbarHtml()`; those groups are package-owned pre-rendered UI that the mount wires, replaces when mismatched, and removes on teardown.

`AttachHost` provides `root`, `nabi`, `pathOfKey(id)`, and `onDispose(dispose)`. An attachment must call `onDispose()` immediately after each direct side effect that needs rollback if later setup throws. Its returned detach function remains supported after successful setup. Cleanup registered through `onDispose()` is rolled back when `attach()` throws; an unregistered direct side effect cannot be observed or rolled back automatically. The hook may be called only while the synchronous `attach()` call is running.

Overlay/panel functions:

- `openPreview({ nabi, surface, locale?, translator?, onBody? })`;
- `openLightbox({ surface, src, alt?, locale?, translator? })`;
- `openSavePanel({ file, surface, locale?, translator? })`;
- `openHistoryPanel({ history, surface, render, locale?, translator?, sessionId? })`;
- `openChoosePanel({ question, options, surface, locale?, translator? })`;
- `openPanel(owner, { anchor, className?, restore?, onClose?, onOutside? })`;
- `openPrompt(owner, { anchor, fields, okLabel, onSubmit, ... })`;
- `watchSettle(owner, { surface?, quietMs? })`.

`openPanel()` and `openPrompt()` are tool layers without a page backdrop. Prompts retain input validation, submission, Escape/outside dismissal, and focus restoration; they do not make the rest of the page inert. Preview, lightbox, save, history, and choice dialogs use a separate full-page modal layer.

`openPreview()` and the preview button scroll the preview card to the current selection's focus, including its character offset inside long paragraphs and nested holders such as table cells and list items. Footnote appendices do not affect position mapping. Closed details ancestors open only in the preview when needed to expose that position. Opening and closing preview preserve the editor document and selection; temporary position markers are removed from the preview and never enter stored HTML.

Links in preview bodies, preview footnote bubbles, and history previews use `target="_blank"` and `rel="noopener noreferrer"`, so they open in a new tab or window without navigating the editor page. These attributes are preview-only and do not change stored links.

`PanelOptions.onOutside` runs after closing for an outside pointer press, after `onClose`; it does not run for Escape or programmatic closure. `PromptOptions.submitOnOutside: true` hides the confirmation button and submits valid values on outside dismissal. Enter also submits; Escape, programmatic closure, and invalid outside submissions leave the document unchanged. Built-in footnote prompts use this option. Textarea prompts align below the whole toolbar, including the property row, and fit within its width and the viewport.

Fullscreen exports: `FULLSCREEN_CLASS`, `isFullscreen`, and `setFullscreen`. UI constants: `TOOLBAR_GROUPS`.

## Rendering and style

```ts
function renderStoredHtml(
  json: unknown,
  registry: Registry,
  options?: { allowLocalUrls?: boolean },
): string | null;

function renderStoredEditorHtml(
  json: unknown,
  registry: Registry,
  options?: { allowLocalUrls?: boolean },
): string | null;

function safeUrl(raw: string | undefined, allowLocal?: boolean): string | null;
```

The stored renderer pair is the only public detached document rendering boundary. Browser HTML parsing and low-level canonical-document rendering are package-private.

Toolbar HTML:

- `toolbarSlots(registry, translator, order?)`;
- `renderToolbarHtml({ registry, locale?, translator?, groups?, layout?, quick? })`;
- `renderViewToolsHtml({ locale?, translator?, showPreview?, showFullscreen? })`.

`ToolbarHtmlOptions.layout` and `quick` have the same types and defaults as `ToolbarOptions`. Pass matching layout and quick-action configuration during SSR and browser mounting.

Style:

- `CORE_CSS`;
- `collectSheets({ wings }, core?)`;
- `injectSheets(document, sheets)`;
- `sheetKey(text)`.

`injectSheets()` shares styles by `Document` and the exact CSS string. Its disposer decrements a reference count; only the final package-owned reference removes the style.

## Wings and factories

Catalog exports:

- marks: `boldWing`, `italicWing`, `underlineWing`, `strikeWing`, `superscriptWing`, `subscriptWing`, `simpleMarkWings`;
- value marks: `typefaceWing`, `fontSizeWing`, `textColorWing`, `highlightWing`, `valueMarkWings`, `makeTypefaceWing`, `makeFontSizeWing`, `makeTextColorWing`, `makeHighlightWing`, and `TYPEFACES`, `FONT_SIZES`, `TEXT_COLORS`, `HIGHLIGHT_COLORS`;
- inline/block: `linkWing`, `footnoteWing`, `headingWing`, `alignWing`, `dropCapWing`, `smallParagraphWing`, `paragraphAttrWings`, `bulletListWing`, `orderedListWing`, `taskListWing`, `listWings`, `quoteWing`, `floatWing`, `FLOAT_WIDTHS`, `detailsWing`, `codeWing`, `dividerWing`, `tableWings`;
- media/tools: `imageWing`, `youtubeWing`, `uploadWing`, `saveFileWing`, `openFileWing`, `localHistoryWing`, `diffWing`, `clearFormatWing`;
- groups: `defaultWings`, `fileWings`;
- picker: `wings`, `wingNames`.

Factories and helpers:

- `simpleMark(spec: SimpleMarkSpec)`;
- `valueMark(spec: ValueMarkSpec)`;
- `boxObject(spec: BoxObjectSpec)`;
- `listFamily(spec: ListFamilySpec)`;
- `makeFloatWing({ widths? })` configures the maximum-width choices in percent, also available through `wings().use('float', { widths })`. See `wings.md#float-regions`.
- `makeImageWing({ allowLocalUrls? })`;
- `makeUploadWing({ allowLocalUrls? })`;
- `makeCodeAttach({ highlight?, version? })`;
- `insertLump`, `removeLump`, `toggleWrap`, `topNodeAt`.

Other wing-related runtime exports include `imageAttach`, `BROKEN_ATTR`, `IMAGE_WIDTHS`, `YOUTUBE_WIDTHS`, `CLEARED_MARKS`, and `CLEARED_ATTRS`.

## Code token helpers

- `tokenize(code, language?)`;
- `dialectOf(language)`;
- `tokensFor(source, language, highlight?)`;
- `usableTokens(answer, source)`;
- `applyTokens(element, tokens, { filler? })`;
- `codeSourceOf(element)`;
- `CODE_TOKEN_ATTR`, `CODE_TOKEN_TYPES`;
- `codeAttach`, `makeCodeAttach`.

```ts
interface CodeToken {
  readonly text: string;
  readonly type?: string;
}

type CodeHighlighter = (
  code: string,
  language: string | null,
) => readonly CodeToken[] | null | undefined;
```

## Tree, command, and HTML types

Root-exported types include:

- tree: `AttrValue`, `Attrs`, `ElementNode`, `NabiNode`, `NabiDoc`;
- selection: `Position`, `Selection`, `EditEnv`;
- command: `Command`, `CommandArgs`, `CommandHand`, `CommandOutcome`;
- editor: `Nabi`, `NabiOptions`, `NabiChange`, `Ask`, `ChooseOption`, `Toast`, `ToastLevel`;
- HTML: `HtmlAttrs`, `HtmlBuilder`, `HtmlBuilders`, `HtmlContext`;
- locale: `Dictionary`, `LocaleText`, `Translator`, `LocaleInput`, `LocaleSource`, `LocaleController`.

Tree values: `P`, `BR`, `isElement`, `isText`.

## Wing declaration types

`Wing.scopedCommands?: readonly string[]` and `StructureDecl.scopedCommands?: readonly string[]` opt a block container or block-holding part into relative child-document execution for selected wing commands. `isolating?: boolean` protects such a holder's editing boundary without limiting it to one paragraph. See `custom-wing.md`. Float and table commands and stored attributes are documented in `wings.md`.

`Wing.joinOnDelete?: boolean` is valid only on a container and defaults to `false`. Enabling it allows boundary Delete/Backspace to join neighboring paragraph text with its first or last text holder, without crossing isolation or a protected nested block. `listFamily()` and the built-in quote enable it. Other block objects are selected before deletion by default. See `custom-wing.md` and `document-model.md#deletion-at-block-boundaries`.

`KeyIntent.shift?: boolean` distinguishes Shift+Enter from Enter. For vertical arrows, `KeyIntent.atVisualEdge?: boolean` identifies the first or last displayed line in the requested direction. The nearest block handles navigation and escape. Other unhandled keys visit ancestor wings up to the nearest isolating holder, allowing list/code handlers inside cells to process indentation before table navigation.

Root-exported wing types include:

`Wing`, `WingPlace`, `StructureDecl`, `WingAction`, `WingButton`, `WingChoice`, `WingField`, `WingContext`, `ContextControl`, `InputRule`, `KeyIntent`, `KeyName`, `ArrowDir`, `OnKey`, `OwnerAt`, `Attach`, `AttachHost`, `Registry`, `RegisteredRule`, `WingName`, `WingUseOptions`, `WingsBuilder`, and the four factory spec types.

Additional wing-star types include `ValueWingOptions`, `FloatWingOptions`, `ImageWingOptions`, `UploadFile`, `UploadItem`, `UploadLimits`, `UploadReject`, `CommitOptions`, `FileStore`, `NabiFileBody`, `NabiFileText`, `HistoryRecord`, `HistoryStorage`, `HistoryView`, `PaintOptions`, `ApplyOptions`, `CodeDialect`, `CodeHighlighter`, and `CodeToken`.

## IO types

Root-exported IO contracts:

`ClipFile`, `PasteData`, `PasteCandidate`, `DocSource`, `IoFilter`, `MdContext`, `MdBuilder`, and `MdBuilders`.

See `io-security.md` before implementing a custom filter.

## Locale values

```ts
interface LocaleSource {
  readonly locale: string;
  onChange(listener: () => void): () => void;
}
interface LocaleController extends LocaleSource {
  setLocale(locale: string): void;
}
type LocaleInput = string | LocaleSource;
function createLocale(initial?: string): LocaleController; // default en
```

Pass the same controller to the editor and every locale-aware mount or overlay.
A string remains a fixed locale. Omitted locale options retain their existing
fallback behavior; they do not automatically subscribe to another mount.
There is no global locale and no implicit editor recreation.

The source retains the full regional tag for date formatting and HTML export.
Translation lookup still uses the primary language. Repeating the exact same
value does nothing. Non-string values throw. Listeners run synchronously after
the value changes; all active listeners are attempted, then listener failures
are reported as an AggregateError. Unsubscribe functions are idempotent.

`makeTranslator(source, extraDictionary)` keeps custom dictionary overrides and
exposes an optional `Translator.onChange(listener)` subscription. Existing custom
translators without that method stay static. Locale-aware browser mounts update
existing labels and direction in place and release subscriptions on unmount or
close. Static renderers read the source's current value without subscribing.
`PromptOptions.translator` allows a prompt to reread field-label and ok-label
getters on locale changes without replacing its inputs.

Changing a locale never loads or edits a document, creates an undo entry, clears
redo, marks a document saved, changes the session ID, restarts an upload, or emits
`Nabi.onChange`. The surface retains its nodes, selection and active IME composition.
Open editor panels retain draft input, focus and selection. Already delivered
plain-text messages and host-supplied literal labels are not translated again.
Viewer sort labels update, but existing row order is retained until another sort
operation; that operation uses the current locale.

- `LOCALES`: supported locale codes: `en`, `zh`, `hi`, `es`, `ar`, `fr`, `bn`, `pt`, `ru`, `id`, `ur`, `de`, `ja`, `fa`, `mr`, `vi`, `te`, `ha`, `tr`, `sw`, `ta`, `ko`, `th`, `it`.
- `RTL_LOCALES`: `ar`, `ur`, `fa`.
- `DICTIONARY`.
- `localeOf(raw)`: normalize a primary language tag; invalid input becomes `en`.
- `localeDirection(code)`: `ltr|rtl`.
- `translate(key, locale, dictionary?, vars?)`.
- `makeTranslator(locale?, extraDictionary?)`.

Translation fallback is requested primary language, then English, then the key. Regional tags normalize to their base language. Arabic, Urdu, and Persian (`ar`, `ur`, `fa`) and their regional variants are RTL. Unfilled `{name}` placeholders remain visible.

## Complete root type-name index

The root entry exports these public type names. Earlier sections and the topic documents own their semantics.

- Assembly and wings: `Registry`, `RegisteredRule`, `Wing`, `WingPlace`, `StructureDecl`, `WingAction`, `WingButton`, `WingChoice`, `WingField`, `WingContext`, `ContextControl`, `InputRule`, `KeyIntent`, `KeyName`, `ArrowDir`, `OnKey`, `OwnerAt`, `Attach`, `AttachHost`, `WingName`, `WingUseOptions`, `WingsBuilder`.
- Factory and built-in options: `SimpleMarkSpec`, `ValueMarkSpec`, `BoxObjectSpec`, `ListFamilySpec`, `ValueWingOptions`, `FloatWingOptions`, `ImageWingOptions`, `CommitOptions`, `PaintOptions`, `ApplyOptions`.
- Tree and editor: `AttrValue`, `Attrs`, `ElementNode`, `NabiNode`, `NabiDoc`, `Position`, `Selection`, `EditEnv`, `Command`, `CommandArgs`, `CommandHand`, `CommandOutcome`, `Nabi`, `NabiOptions`, `NabiChange`, `Ask`, `ChooseOption`, `Toast`, `ToastLevel`.
- HTML and IO: `HtmlAttrs`, `HtmlBuilder`, `HtmlBuilders`, `HtmlContext`, `StoredHtmlOptions`, `ClipFile`, `PasteData`, `PasteCandidate`, `DocSource`, `IoFilter`, `MdContext`, `MdBuilder`, `MdBuilders`, `FileStore`, `NabiFileBody`, `NabiFileText`.
- Surface and persistence mounts: `EditSurfacePort`, `Surface`, `SurfaceActions`, `SurfaceOptions`, `PasteUrlHandler`, `FileMount`, `FileMountOptions`, `SaveFormat`, `UploadMount`, `UploadOptions`, `UploadTask`, `Uploader`, `HistoryMount`, `HistoryMountOptions`, `HistoryRecord`, `HistoryStorage`, `HistoryView`.
- UI: `Toolbar`, `ToolbarButton`, `ToolbarOptions`, `ToolbarPanelContext`, `ToolbarPanelOptions`, `ToolbarPanelRenderer`, `ContextGroupView`, `ContextToolbar`, `ContextToolbarOptions`, `HintOptions`, `Hints`, `PickedMark`, `PickedMarkOptions`, `Sticky`, `StickyOptions`, `ViewTools`, `ViewToolsOptions`, `PreviewOptions`, `LightboxOptions`, `Overlay`, `UploadView`, `UploadViewOptions`, `ChoosePanelOptions`, `HistoryPanelOptions`, `SavePanelOptions`, `Panel`, `PanelOptions`, `PromptField`, `PromptOptions`, `Settle`, `SettleOptions`, `ToolbarHtmlOptions`, `ToolbarSlot`, `ViewToolsVisibility`, `ViewToolsHtmlOptions`.
- Upload and code data: `UploadFile`, `UploadItem`, `UploadLimits`, `UploadReject`, `CodeDialect`, `CodeHighlighter`, `CodeToken`.
- Locale: `Dictionary`, `LocaleText`, `Translator`, `LocaleInput`, `LocaleSource`, `LocaleController`.

## Separate-entry type names

- `nabi-note/ssr`: `Registry`, `StoredHtmlOptions`, `ToolbarHtmlOptions`, `ToolbarSlot`, `WingName`, `WingsBuilder`, `Wing`, `AttrValue`, `Attrs`, `ElementNode`, `NabiNode`, `NabiDoc`, `Translator`, `LocaleInput`, `LocaleSource`, `LocaleController`.
- `nabi-note/viewer`: `ViewerAttachment`, `ViewerOptions`, `TableSortOptions`, `SortDirection`, `SortState`, `CodePaintOptions`, `CodeHighlighter`, `CodeToken`. Value exports for footnotes are `attachFootnotes` and `FOOTNOTE_ATTR`; `ViewerOptions.footnotes` defaults to true. Outline exports: `mountOutline`, `OutlineItem`, `OutlineState`, `OutlineOptions`, `OutlineAttachment`, `OutlineCloseReason`. `ViewerOptions.outline?: OutlineOptions | false` opts into the same attachment, exposed as `ViewerAttachment.outline`. See `viewer-diff.md#heading-outline` for callbacks, empty state, scrolling, and lifecycle.
- `nabi-note/diff`: `CharRange`, `DiffEntry`, `DiffKind`, `DiffPaneBlock`, `DocDiff`, `DiffOptions`, `DiffMountOptions`, `DiffMount`, `DiffWingMountOptions`, `DiffWingMount`, `DiffMergeRange`, `DiffMergeChange`, `DiffMergePlan`, `DiffMergeProposal`.
- `nabi-note/merge`: `MergeUnit`, `MergeOptions`, `MergeConflict`, `DocMerge`, `MergeResolution`, `MergeSource`, `MergeChange`, `MergeConflictState`, `MergeState`, `MergeSessionOptions`, `MergeSession`, `MergeMountOptions`, `MergeMount`, `MergeResult`. See `merge.md` for the entry's functions and state contract.

## Icon themes and view-tool visibility

`ViewToolsOptions` and `ViewToolsHtmlOptions` share `showPreview?: boolean` and `showFullscreen?: boolean`; both default to true. Both false renders no tools wrapper. Mount only connects visible controls. Use matching flags for SSR and mounting. `ViewToolsVisibility` is available from the core and SSR entry points.

`WingButton`, `WingChoice`, and icon-capable context declarations add `icon?: string` for a packaged fallback asset ID. Existing `svg` fields remain supported. CSS `--nabi-icon-<key>` URL overrides apply to wings and built-in controls, including preview/fullscreen, panels, diff, and viewer sorting. See `icons.md` for keys, asset delivery, and compatibility.
