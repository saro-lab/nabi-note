# Document and editing contract

## NABI TREE

A document is an array of element nodes. There is no root object.

```ts
type AttrValue = string | number;
type Attrs = Readonly<Record<string, AttrValue>>;

interface ElementNode {
  readonly w: string;
  readonly a?: Attrs;
  readonly ch: readonly NabiNode[];
  readonly _id?: string;
}

type NabiNode = ElementNode | string;
type NabiDoc = readonly ElementNode[];
```

User JSON uses `w`, optional `a`, and optional or empty `ch`. Text is a plain string. `getJson()` removes every internal `_` field, including `_id`.

Core reserved words are:

- `p`: every root block is a paragraph node.
- `br`: an explicit line break.

All other words belong to registered wings or their declared parts.

## Normalization

Every load and every successful command passes through the same normalization layer.

- The document always contains at least one paragraph.
- Loose inline content is gathered into paragraphs.
- A block object is wrapped by one paragraph.
- A paragraph mixing text and block objects is split.
- When text formatting encloses a block object in imported HTML or JSON, the object gets its own paragraph at that position. Text on either side keeps its formatting. For example, `<strong>A<img src="/a.png">B</strong>` produces a bold A, a standalone image, and a bold B in separate paragraphs. Inline-only content such as a details summary still excludes block objects.
- Adjacent text nodes merge; empty strings disappear.
- Void objects lose children.
- Inline terminals (the official `fn` footnote) stay between characters, lose children, and run their wing repair; a rejected one is removed. At the root they are wrapped in a paragraph like other inline content.
- Wing repair hooks validate wing-specific values and structures.
- Unregistered wrappers are removed, their children are normalized in place, and their attributes are discarded.
- A text paragraph keeps only `h` 1..6, `a` `l|c|r`, `dc` 1, and `small` 1. Headings drop `small`.
- A valid heading removes `a`; headings never retain paragraph alignment.
- An object wrapper paragraph keeps only alignment, unless the object declares `noAlign`.
- Boolean attributes declared by a wing keep numeric `1` only.
- Non-finite numbers and `_`-prefixed attributes are removed.
- Internal IDs are unique and deterministic from document paths when no valid ID is preserved.

Tables can carry `a.full: 1` to fill at least 100% of their containing width; absent means content-based sizing. The flag preserves wrapper alignment and sorting. See `wings.md#table-full-width`.

Table cells can carry `a.bg` with `yellow|green|cyan|pink|purple|orange`; absent means the default cell/header background. Invalid names are removed. This is a cell attribute, so text-format clearing and content deletion preserve it. See `wings.md` for `setCellColor` and selection rules.

Cells are isolating block holders, not single-paragraph holders. They preserve multiple paragraphs and supported blocks; nested tables/floats are unwrapped recursively. Header cells (`td.a.th: 1`) strip descendant paragraph heading attributes. Cell boundaries remain intact during neighboring deletion and range editing.

Do not depend on malformed tree shape surviving a round trip.

## Positions and selections

```ts
interface Position {
  readonly path: readonly number[];
  readonly offset: number;
}

interface Selection {
  readonly anchor: Position;
  readonly focus: Position;
}
```

A path descends by child indices and must end at a caret holder: a paragraph or an inline holder such as a code block or details summary. The offset is a UTF-16 text/unit offset in that holder. Text offsets are normalized to Unicode grapheme boundaries with `Intl.Segmenter` and a built-in fallback. A `br`, an object terminal, or an inline terminal such as a footnote occupies one unit. An object wrapper paragraph has only offsets 0 and 1, before and after the object.

A selection may be backward. A collapsed selection has equal anchor and focus. Object selection is the ordinary 0..1 range over one wrapper paragraph; it is not separate state.

`nabi.select(selection)` clones its input and returns `false` for a position that does not exist. `getSelection()` returns a fresh deeply frozen snapshot. A collapsed offset inside a grapheme snaps to the nearest boundary. Range endpoints expand outward so a partial grapheme is never selected.

## Creating and loading

```ts
const { nabi, registry } = createNabiWith(wings, {
  doc,
  allowLocalUrls,
  locale,
  ask,
  toast,
  toastMs,
  toastMax,
  onError,
  undoLimit: 200,
  typingMergeMs: 1000,
});
```

- A valid `doc` becomes the initial clean state.
- Invalid or throwing initial data falls back to the valid empty document.
- `setJson(value)` accepts a root array, normalizes it, and returns a boolean.
- `setHtml(html)` uses the browser factory's internal `DOMParser` adapter.
- Blank `null`, `undefined`, whitespace, or `[]` clears to an empty document.
- Invalid nonblank input returns `false` without replacing the current document.
- Loading is refused while the editor is locked.
- A successful load is undoable and establishes the new clean baseline.
- `undoLimit` defaults to 200 and must be an integer of 1 or greater.
- `typingMergeMs` defaults to 1000 and must be finite and non-negative. Set it to 0 to disable typing coalescing.

HTML import is described in `io-security.md`.

## Published and editor HTML

- `getHtml()` creates published/storage HTML. When the document has footnotes, it numbers them in tree order and appends one `section[data-nabi-footnotes]` list after the last block. Rendering a single block (diff, merge, Markdown fallback) never appends that list.
- `getEditorHtml()` creates editing HTML with deterministic `data-key`, content seals, fillers, and edit-only markup. Footnote markers there are sealed, empty, and unnumbered; the editing surface numbers them and draws the footnote list outside `contenteditable`.
- `renderStoredHtml(json, registry)` and `renderStoredEditorHtml(json, registry)` are the detached equivalents.
- Leading paragraph spaces (including inside inline formatting), multiple spaces, and trailing spaces are protected in HTML output so browser whitespace collapse does not change visible content. Code boxes retain literal source spaces in their `pre > code` output, so copying code does not turn indentation into nonbreaking spaces; literal nonbreaking spaces in the source remain unchanged.
- Copy/cut HTML also protects spaces at the selected fragment's edges, even when the selection splits a run of spaces. Whitespace-only fragments containing protected spaces survive HTML paste. Storage reloads and preview retain the visible spaces.
- Empty published paragraphs render as `<p></p>`. Editor HTML uses a marked filler `br`. A sole unmarked `br` is a real line, and a trailing real `br` receives a separate marked editor-only filler.

Never persist editor HTML as content. It is an implementation representation for mounting and hydration.

## Commands

```ts
type CommandArgs = Readonly<Record<string, unknown>>;
type CommandHand = 'keyboard' | 'pointer';

type Command = (
  doc: NabiDoc,
  selection: Selection,
  args: CommandArgs,
  env: EditEnv,
) => CommandOutcome | null;
```

Commands are pure. Return a new `{ doc, selection, arm? }` or `null` for no change. Custom commands receive frozen document and selection clones, a descriptor-validated frozen plain-data argument snapshot, and a read-only environment facade. Accessors, cycles, custom prototypes, functions, and symbols in custom command arguments are rejected before the command runs.

`nabi.applyCommand(name, args?, by?)` validates every result even when it reuses the current references. It returns `false` when the command is unknown, invalid, locked, throws, fails repair or normalization, or produces no change. A failed command leaves document, selection, armed state, and undo history unchanged. Command, repair, and normalization failures are reported to `NabiOptions.onError`. The error callback itself is isolated. The default hand is `keyboard`. With a collapsed caret, keyboard mark commands may arm a mark for future text; pointer commands refuse that hidden action and can notify the user.

`nabi.group(fn)` groups successful mutations into one undo entry. Consecutive typing coalesces only while the previous insertion is within `typingMergeMs`; 0 disables coalescing. The undo stack keeps at most `undoLimit` snapshots.

Inserting a divider inside a text paragraph splits it at the caret. A caret at the start or end places the divider before or after that paragraph. An empty paragraph becomes the divider's wrapper. A text selection places the divider at the earlier endpoint and preserves the selected text.

## Leaving a block object

In the mounted editor, plain Up or Down exits a selected block object or a caret at its outer boundary in the pressed direction. From inside a block, arrows move through its visible lines and contents first. A table moves within the same column until there is no row in that direction. The summary is the only visible content of closed details.

On exit, Up moves to the end of the immediately preceding text paragraph and Down to the start of the immediately following one. Headings and empty text paragraphs count. At a document edge or between two objects, the editor inserts one ordinary paragraph on the requested side. Nested objects exit one level at a time, within the same parent. For a float, before and after follow document order. A move into an existing paragraph adds no undo step. Creating a paragraph and moving the caret there take one undo step together.

Typing at a wrapper's offset 0 or 1 uses this same destination. When exactly one wrapper is selected, the focus end determines the side. This includes IME input: committed characters enter the document once, cancellation preserves the object, and Backspace after typing edits the new text. An explicit Backspace or Delete on a whole-object selection still deletes that object.

Enter or Shift+Enter with exactly one block object selected opens a new, empty paragraph on the focus side. For example, clicking a divider and pressing Enter opens a paragraph immediately below the divider.

On mobile, a document that ends with a top-level block object has a blank tap area below it. Tapping there creates an ordinary paragraph after the object and places the caret in it. Until tapped, the area is editing UI only and contributes nothing to stored JSON or HTML. A final text paragraph, including an empty paragraph or heading, already provides a place to type.

## Deletion at block boundaries

`deleteForward` and `deleteBackward` distinguish text joining from whole-object deletion. These rules apply to a collapsed caret; an existing selection is deleted normally.

- At the end of a text paragraph, Delete first selects an adjacent protected block. Backspace at the start of a text paragraph does the same for the preceding protected block. The paragraph and block contents remain unchanged until another deletion removes the selected block.
- If that text paragraph is empty, the first deletion removes only the empty paragraph and selects the adjacent protected block. For example, Delete in an empty paragraph above an image moves the preserved image into the removed paragraph's document position. The image is deleted only by a later deletion while selected.
- Block objects are protected by default, including `img`, `youtube`, `hr`, `table`, `code`, `details`, `float`, and custom blocks. A container can opt into text joining with `Wing.joinOnDelete: true`; built-in lists (`ul`, `ol`, `tl`), quotes, and containers created by `listFamily()` do so. Code, details, and float contents are not pulled into a neighboring text paragraph by boundary deletion.
- A collapsed caret at an object wrapper's offset 0 with Delete, or offset 1 with Backspace, first selects a protected object. Adjacent protected objects also require selection before deletion.
- Text paragraphs and headings retain text joining. Lists and quotes retain their text-joining and internal editing rules. Joining never crosses a protected nested block or an isolating scope. Deleting an empty paragraph before a heading, list, or quote preserves the destination's formatting and structure and places the caret inside it.
- An empty paragraph has no text or content units. Spaces, real `br` line breaks, and footnote markers count as content; the editor-only filler does not.
- Cell isolation remains intact. Editing inside a cell does not join it with another cell or remove a neighboring table. Explicit whole-table selection can still be deleted.

The editing surface applies the same boundary policy to keyboard deletion and mobile `beforeinput` deletion. Adjacent footnotes and file attachments retain their select-first behavior; ordinary linked text remains editable as text.

## Change events

```ts
interface NabiChange {
  readonly doc: boolean;
  readonly selection: boolean;
  readonly armed: boolean;
  readonly loaded?: boolean;
  readonly paragraphs: readonly string[];
  readonly removed: readonly string[];
}
```

`onChange()` returns an unsubscribe function. Each listener runs independently: one listener throwing does not stop later listeners or roll back the committed command. Such exceptions are reported through `onError`. `paragraphs` and `removed` contain internal paragraph IDs for incremental redraw. Treat them as transient rendering hints, not stored identities.

A successful document replacement emits `loaded: true`. Ordinary typing, paste commands, undo, and redo do not. The diff-wing integration uses this distinction to move its baseline only when a document is loaded.

## Saved state and locking

`isChanged()` compares the current document with the saved baseline. Initial content and a successful load are clean. A successful native `.nabi` save marks the exact saved snapshot clean; HTML and Markdown exports do not.

Upload and other package integrations can lock the editor through package-private capabilities. The public `Nabi` facade exposes no `$` members. While locked, document-changing commands, undo, redo, and loading are refused. Do not bypass the lock by changing the surface DOM.

## IME and surface ownership

The mounted surface controls composition and selection mapping.

- Composition DOM is temporarily authoritative until the composition boundary.
- The surface prefers `InputEvent.getTargetRanges()` when available.
- Empty Android composition gets a real text slot.
- Structural actions first synchronize the actual DOM selection.
- Correction input may be deferred; default `correctionDeferMs` is 80.
- Double-Enter for container escape defaults to 180 ms. Double-Escape and double-Shift default to 350 ms. An explicit surface `doubleEnterMs` also sets the double-Escape window; it does not change double-Shift.

A host may read the root, but must not rewrite active text nodes, set `innerHTML`, remount the root, or force a redraw during composition. Use editor methods and commands.
