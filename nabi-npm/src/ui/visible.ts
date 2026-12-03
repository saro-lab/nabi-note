import { isWrapper, takesAlign, type ElementNode, type NabiDoc } from '../schema/index.js';
import { isolationPath, nodeAt, type EditEnv, type Position } from '../doc/index.js';
import type { Selection } from '../caret/index.js';
import { $inlineTerminalOf, type Registry, type Wing } from '../wing/index.js';
import { paragraphTargets } from '../wing/paragraph-target.js';

const policies = new WeakMap<
  ReachAt,
  {
    readonly doc: NabiDoc;
    readonly selection: Selection;
    readonly env: EditEnv;
    readonly registry: Registry;
    readonly scopes: readonly (readonly string[])[];
    readonly crossesScope: boolean;
  }
>();

export interface ReachAt {
  readonly holder: ElementNode | null;
  readonly inline: boolean;
  readonly holderWing: Wing | null;
  readonly holderIsOwnNode: boolean;
  readonly blockParent: ElementNode | null;
  readonly blockParentWing: Wing | null;
  readonly top: ElementNode | null;
  readonly topIsWrapper: boolean;
  readonly topTakesAlign: boolean;
}

export function reachAt(doc: NabiDoc, pos: Position, registry: Registry, env: EditEnv, selection?: Selection): ReachAt {
  const holder = nodeAt(doc, pos.path);
  const holderWing = holder ? registry.ownerOf(holder.w) : null;
  const holderIsOwnNode = holder !== null && holderWing !== null && holderWing.w === holder.w;
  const inline = holder !== null && env.inlineHolders.has(holder.w);

  let blockParent: ElementNode | null = null;
  for (let depth = pos.path.length - 1; depth >= 1; depth -= 1) {
    const node = nodeAt(doc, pos.path.slice(0, depth));
    if (!node) continue;
    if (env.blockHolders.has(node.w)) {
      blockParent = node;
      break;
    }
    if (env.inlineHolders.has(node.w)) break;
  }
  const top = nodeAt(doc, [pos.path[0] ?? 0]);

  const reach: ReachAt = {
    holder,
    inline,
    holderWing,
    holderIsOwnNode,
    blockParent,
    blockParentWing: blockParent ? registry.ownerOf(blockParent.w) : null,
    top,
    topIsWrapper: top !== null && isWrapper(top, env),
    topTakesAlign: top === null || takesAlign(top, env),
  };
  const scopes: (readonly string[])[] = [];
  for (let depth = pos.path.length - 1; depth > 0; depth -= 1) {
    const node = nodeAt(doc, pos.path.slice(0, depth));
    if (!node || !env.isolating?.has(node.w)) continue;
    const wing = registry.ownerOf(node.w);
    const declaration = wing?.w === node.w ? wing : wing?.parts?.[node.w];
    if (declaration?.scopedCommands) scopes.push(declaration.scopedCommands);
  }
  const selected = selection ?? { anchor: pos, focus: pos };
  const anchorScope = isolationPath(doc, selected.anchor.path, env);
  const focusScope = isolationPath(doc, selected.focus.path, env);
  const crossesScope =
    anchorScope?.length !== focusScope?.length ||
    (anchorScope?.some((value, index) => value !== focusScope?.[index]) ?? false);
  policies.set(reach, { doc, selection: selected, env, registry, scopes, crossesScope });
  return reach;
}

export function admits(reach: ReachAt, childW: string): boolean {
  const policy = policies.get(reach);
  if (policy?.crossesScope) return false;
  const child = policy?.registry.wingOf(childW);
  if (child && policy?.scopes.length) {
    const commands = (child.buttons ?? (child.button ? [child.button] : [])).flatMap(({ action }) =>
      action && 'command' in action ? [action.command] : [],
    );
    if (commands.length && policy.scopes.some((scope) => !commands.some((command) => scope.includes(command))))
      return false;
  }
  const parent = reach.blockParent;
  const wing = reach.blockParentWing;
  if (!parent || !wing) return true;
  if (wing.w !== parent.w) return true;
  return wing.allows === undefined || wing.allows.includes(childW);
}

export function visibleAt(reach: ReachAt, wing: Wing): boolean {
  switch (wing.place) {
    case 'tool':
      return true;
    case 'mark':
      return !(reach.inline && reach.holderIsOwnNode);
    case 'attr':
      {
        const policy = policies.get(reach);
        if (policy) return paragraphTargets(policy.doc, policy.selection, wing.attrKey ?? '', policy.env).length > 0;
      }
      if (!reach.topIsWrapper) return true;
      return wing.attrKey === 'a' && reach.topTakesAlign;
    default:
      if ($inlineTerminalOf(wing)) return !(reach.inline && reach.holderIsOwnNode);
      return !reach.inline && admits(reach, wing.w);
  }
}
