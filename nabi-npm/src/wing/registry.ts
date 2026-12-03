import { $fromJson, $guarded, BR, P, RESERVED, isElement, type ElementNode, type NabiNode } from '../schema/index.js';
import type { EditEnv } from '../doc/index.js';
import { parseNodes, renderEditorHtml, renderHtml } from '../html/index.js';
import type {
  HtmlAppendices,
  HtmlAppendix,
  HtmlBuilder,
  HtmlBuilders,
  HtmlOptions,
  ImportOptions,
} from '../html/index.js';
import {
  $assertIoFilter,
  type IoFilter,
  type MdAppendices,
  type MdAppendix,
  type MdBuilder,
  type MdBuilders,
} from '../io/index.js';
import {
  coreCommands,
  createNabi,
  type Command,
  type Nabi,
  type NabiCoreOptions,
  type NabiOptions,
} from '../editor/index.js';
import { $builtinAttrTypes, $closeBuiltinAttrs, $closeKnownTypes, $isBuiltinWing } from '../schema/env.js';
import { erectsNode, type Attach, type InputRule, type StructureDecl, type Wing } from './contract.js';
import { bindCommandScopes, scopeBlockCommand } from './scope.js';
import { $collectParagraphTargets } from './paragraph-target.js';
import { $inlineTerminalOf } from './inline.js';

const COMMAND_NAME = /^[a-z][a-z0-9]*([A-Z][A-Za-z0-9]*)+$/;
const SHORTCUT = /^(?:[A-Z0-9]|↑|↓)$/;
const ACCELERATOR = /^mod\+[a-z]$/;
const EXTENSION_NAME = /^ex[A-Z0-9][A-Za-z0-9]*$/;
const OFFICIAL_WINGS = new Set([
  'b',
  'i',
  'u',
  's',
  'sup',
  'sub',
  'tf',
  'fs',
  'tc',
  'hl',
  'a',
  'h',
  'align',
  'dc',
  'small',
  'ul',
  'ol',
  'tl',
  'quote',
  'float',
  'details',
  'code',
  'hr',
  'table',
  'img',
  'youtube',
  'fn',
  'upload',
  'save',
  'open',
  'localHistory',
  'diff',
  'clearFormat',
]);
const CORE_COMMAND_NAMES = new Set(Object.keys(coreCommands()));
const RESERVED_FILTER_IDS = new Set(['nabi', 'html', 'markdown', 'text']);

export interface RegisteredRule extends InputRule {
  readonly w: string;
}

export interface Registry {
  readonly wings: readonly Wing[];
  readonly env: EditEnv;
  readonly builders: HtmlBuilders;
  readonly commands: Readonly<Record<string, Command>>;
  readonly claim: ImportOptions['claim'] | undefined;
  readonly inputRules: readonly RegisteredRule[];
  readonly attaches: readonly Attach[];
  readonly escapes: ReadonlyMap<string, readonly string[]>;
  readonly doubles: ReadonlyMap<string, string>;
  readonly ioFilters: readonly IoFilter[];
  readonly mdBuilders: MdBuilders;
  readonly appendices: HtmlAppendices;
  readonly mdAppendices: MdAppendices;
  ownerOf(typeW: string): Wing | null;
  wingOf(w: string): Wing | null;
}

function fail(message: string): never {
  throw new Error(`wing 등록 실패 — ${message}`);
}

function allowsRepair(allowed: ReadonlySet<string>): (node: ElementNode) => ElementNode {
  const admit = (nodes: readonly NabiNode[]): NabiNode[] => {
    const out: NabiNode[] = [];
    let loose: NabiNode[] = [];
    const flush = (): void => {
      if (loose.length === 0) return;
      out.push({ w: P, ch: loose });
      loose = [];
    };
    for (const node of nodes) {
      if (!isElement(node)) {
        loose.push(node);
        continue;
      }
      if (allowed.has(node.w)) {
        flush();
        out.push(node);
        continue;
      }
      for (const inner of admit(node.ch)) {
        if (isElement(inner) && allowed.has(inner.w)) {
          flush();
          out.push(inner);
        } else loose.push(inner);
      }
    }
    flush();
    return out;
  };
  return (node) => {
    const ch = admit(node.ch);
    if (ch.length === node.ch.length && ch.every((child, i) => child === node.ch[i])) return node;
    const next: { w: string; a?: ElementNode['a']; ch: readonly NabiNode[]; _id?: string } = { w: node.w, ch };
    if (node.a) next.a = node.a;
    if (node._id !== undefined) next._id = node._id;
    return next;
  };
}

export interface RegistryExtra {
  readonly ioFilters?: readonly IoFilter[];
}

export function makeRegistry(wings: readonly Wing[], extra?: RegistryExtra): Registry {
  const byType = new Map<string, Wing>();
  const byW = new Map<string, Wing>();
  const shortcuts = new Map<string, string>();
  const accelerators = new Map<string, string>();
  const filterIds = new Map<string, string>();

  for (const filter of extra?.ioFilters ?? []) {
    $assertIoFilter(filter);
    if (RESERVED_FILTER_IDS.has(filter.id)) fail(`IO 필터 id "${filter.id}" 는 내장 형식에서 예약한 값입니다`);
    if (filterIds.has(filter.id)) fail(`IO 필터 id "${filter.id}" 를 호스트에서 중복으로 지정했습니다`);
    filterIds.set(filter.id, '호스트');
  }

  for (const wing of wings) {
    if (!wing.w) fail('wing에 w(이름)가 없습니다');
    const custom = !OFFICIAL_WINGS.has(wing.w);
    const builtinTypes = new Set($builtinAttrTypes(wing) ?? []);
    if (RESERVED.has(wing.w)) fail(`"${wing.w}" 는 코어 예약어이므로 wing에서 사용할 수 없습니다`);
    if (custom && !EXTENSION_NAME.test(wing.w))
      fail(`custom wing 이름 "${wing.w}" 는 ex 뒤에 영문자와 숫자만 사용할 수 있습니다`);
    if (!['mark', 'void', 'container', 'attr', 'tool'].includes(wing.place))
      fail(`"${wing.w}" 의 place가 올바르지 않습니다`);
    if (byW.has(wing.w) || byType.has(wing.w)) fail(`"${wing.w}" 가 중복으로 등록되었습니다`);
    if (OFFICIAL_WINGS.has(wing.w) && !$isBuiltinWing(wing)) {
      fail(`"${wing.w}" 는 package 공식 wing 인스턴스만 해당 이름을 사용할 수 있습니다`);
    }
    const stringList = (label: string, value: unknown): readonly string[] => {
      if (!Array.isArray(value) || value.some((item) => typeof item !== 'string' || item === '')) {
        fail(`"${wing.w}" 의 ${label} 는 빈 값이 없는 문자열 배열이어야 합니다`);
      }
      if (new Set(value).size !== value.length) fail(`"${wing.w}" 의 ${label} 에 중복된 이름이 있습니다`);
      return value;
    };
    if (wing.attrs !== undefined) stringList('attrs', wing.attrs);
    if (wing.boolAttrs !== undefined) stringList('boolAttrs', wing.boolAttrs);
    if (wing.scopedCommands !== undefined) {
      stringList('scopedCommands', wing.scopedCommands);
      if (wing.place !== 'container' || wing.holds !== 'blocks')
        fail(`"${wing.w}" 의 scopedCommands 는 blocks container에만 지정할 수 있습니다`);
      for (const name of wing.scopedCommands) {
        if (!COMMAND_NAME.test(name) || CORE_COMMAND_NAMES.has(name))
          fail(`"${wing.w}" 의 scopedCommands 에 잘못된 wing command "${name}" 가 있습니다`);
      }
    }
    if (wing.clearable !== undefined && typeof wing.clearable !== 'boolean')
      fail(`"${wing.w}" 의 clearable 은 true/false여야 합니다`);
    if (wing.clearable !== undefined && wing.place !== 'mark' && wing.place !== 'attr') {
      fail(`"${wing.w}" 의 clearable 은 mark 또는 attr 에만 사용할 수 있습니다`);
    }
    if ((wing.attrs !== undefined || wing.boolAttrs !== undefined) && !erectsNode(wing.place)) {
      fail(`"${wing.w}" 의 attrs/boolAttrs 는 node를 세우는 wing에만 사용할 수 있습니다`);
    }
    if (wing.place === 'container') {
      if (wing.holds !== 'blocks' && wing.holds !== 'inline') fail(`"${wing.w}" 컨테이너의 holds가 올바르지 않습니다`);
    } else {
      if (wing.holds !== undefined) fail(`"${wing.w}" 의 holds 는 container에만 지정할 수 있습니다`);
      if (wing.singleParagraph !== undefined)
        fail(`"${wing.w}" 의 singleParagraph 는 container에만 지정할 수 있습니다`);
    }
    if (wing.singleParagraph !== undefined && typeof wing.singleParagraph !== 'boolean') {
      fail(`"${wing.w}" 의 singleParagraph 는 true/false여야 합니다`);
    }
    if (wing.singleParagraph === true && wing.holds !== 'blocks') {
      fail(`"${wing.w}" 의 singleParagraph 는 blocks holder에만 사용할 수 있습니다`);
    }
    if (wing.joinOnDelete !== undefined && (typeof wing.joinOnDelete !== 'boolean' || wing.place !== 'container')) {
      fail(`"${wing.w}" 의 joinOnDelete는 container에서 true/false로 지정해야 합니다`);
    }
    if (
      wing.isolating !== undefined &&
      (typeof wing.isolating !== 'boolean' || wing.place !== 'container' || wing.holds !== 'blocks')
    ) {
      fail(`"${wing.w}" 의 isolating은 blocks container에서 true/false로 지정해야 합니다`);
    }
    if (wing.allows !== undefined && wing.place !== 'container')
      fail(`"${wing.w}" 의 allows 는 container에만 지정할 수 있습니다`);
    if (wing.allows !== undefined) stringList('allows', wing.allows);
    byW.set(wing.w, wing);

    if (erectsNode(wing.place)) {
      if (!wing.toHtml) fail(`"${wing.w}" 는 노드를 생성하는 wing이지만 toHtml이 없습니다`);
      byType.set(wing.w, wing);
    }
    if (wing.place === 'container' && !wing.holds) fail(`"${wing.w}" 컨테이너에 holds 선언이 없습니다`);
    if (wing.place !== 'container' && wing.parts) fail(`"${wing.w}" — parts 는 컨테이너에만 지정할 수 있습니다`);
    if (wing.noAlign && wing.place !== 'void' && wing.place !== 'container') {
      fail(`"${wing.w}" — noAlign 은 void 또는 container에만 지정할 수 있습니다`);
    }

    for (const part of Object.keys(wing.parts ?? {})) {
      const decl = wing.parts?.[part] as StructureDecl;
      if (RESERVED.has(part)) fail(`"${wing.w}" 의 부품 "${part}" 가 코어 예약어입니다`);
      if (byW.has(part) || byType.has(part)) fail(`부품 "${part}" 가 이미 등록된 다른 이름과 부딪힙니다`);
      if (!builtinTypes.has(part) && !EXTENSION_NAME.test(part)) {
        fail(`"${wing.w}" 의 custom 부품 "${part}" 는 ex namespace여야 합니다`);
      }
      if (!wing.partHtml?.[part]) fail(`"${wing.w}" 의 부품 "${part}" 에 partHtml 구현이 없습니다`);
      if (decl.holds !== 'blocks' && decl.holds !== 'inline')
        fail(`"${wing.w}" 의 부품 "${part}" holds가 올바르지 않습니다`);
      if (decl.singleParagraph !== undefined && typeof decl.singleParagraph !== 'boolean') {
        fail(`"${wing.w}" 의 부품 "${part}" singleParagraph는 true/false여야 합니다`);
      }
      if (decl.singleParagraph === true && decl.holds !== 'blocks') {
        fail(`"${wing.w}" 의 부품 "${part}" singleParagraph는 blocks holder에만 사용할 수 있습니다`);
      }
      if (decl.isolating !== undefined && (typeof decl.isolating !== 'boolean' || decl.holds !== 'blocks')) {
        fail(`"${wing.w}" 의 부품 "${part}" isolating은 blocks holder에서 true/false로 지정해야 합니다`);
      }
      if (decl.scopedCommands !== undefined) {
        stringList(`part "${part}" scopedCommands`, decl.scopedCommands);
        if (decl.holds !== 'blocks') fail(`"${part}" 의 scopedCommands는 blocks holder에만 지정할 수 있습니다`);
        for (const name of decl.scopedCommands) {
          if (!COMMAND_NAME.test(name) || CORE_COMMAND_NAMES.has(name))
            fail(`"${part}" 의 scopedCommands에 잘못된 wing command "${name}" 가 있습니다`);
        }
      }
      if (decl.attrs !== undefined) stringList(`부품 "${part}" attrs`, decl.attrs);
      if (decl.boolAttrs !== undefined) stringList(`부품 "${part}" boolAttrs`, decl.boolAttrs);
      byType.set(part, wing);
    }

    for (const [type, attrs, boolAttrs] of [
      [wing.w, wing.attrs ?? [], wing.boolAttrs ?? []] as const,
      ...Object.entries(wing.parts ?? {}).map(
        ([part, decl]) => [part, decl.attrs ?? [], decl.boolAttrs ?? []] as const,
      ),
    ]) {
      if (!builtinTypes.has(type)) {
        for (const attr of attrs)
          if (!EXTENSION_NAME.test(attr)) fail(`custom 타입 "${type}" 의 attr "${attr}" 는 ex namespace여야 합니다`);
        for (const attr of boolAttrs)
          if (!attrs.includes(attr)) fail(`custom 타입 "${type}" 의 bool attr "${attr}" 를 attrs에도 선언해야 합니다`);
      }
    }

    for (const key of Object.keys(wing.partHtml ?? {}))
      if (!wing.parts?.[key]) fail(`"${wing.w}" 의 partHtml "${key}" 선언이 parts에 없습니다`);
    for (const key of Object.keys(wing.partMd ?? {}))
      if (!wing.parts?.[key]) fail(`"${wing.w}" 의 partMd "${key}" 선언이 parts에 없습니다`);
    for (const key of Object.keys(wing.partRepair ?? {}))
      if (!wing.parts?.[key]) fail(`"${wing.w}" 의 partRepair "${key}" 선언이 parts에 없습니다`);

    if (wing.place === 'attr') {
      if (!wing.attrKey) fail(`"${wing.w}" 는 문단 속성 wing이지만 attrKey가 없습니다`);
      if (!['h', 'a', 'dc', 'small'].includes(wing.attrKey)) {
        fail(`"${wing.w}" 의 attrKey "${wing.attrKey}" 는 허용된 문단 속성(h·a·dc·small)에 포함되지 않습니다`);
      }
    }

    for (const name of Object.keys(wing.commands ?? {})) {
      if (!COMMAND_NAME.test(name))
        fail(`"${wing.w}" 의 커맨드 "${name}" 가 이름 규칙(동사+목적어 카멜)을 따르지 않습니다`);
      if (CORE_COMMAND_NAMES.has(name)) fail(`"${wing.w}" 의 커맨드 "${name}" 가 core command와 부딪힙니다`);
    }

    for (const button of [wing.button, ...(wing.buttons ?? [])]) {
      const shortcut = button?.shortcut;
      if (shortcut !== undefined) {
        if (!SHORTCUT.test(shortcut))
          fail(`"${wing.w}" 의 단축키 "${shortcut}" 는 라틴 대문자·숫자 한 글자 또는 ↑·↓여야 합니다`);
        const taken = shortcuts.get(shortcut);
        if (taken) fail(`단축키 "${shortcut}" 를 "${taken}" 와 "${wing.w}" 가 중복으로 지정했습니다`);
        shortcuts.set(shortcut, wing.w);
      }
      const accelerator = button?.accelerator;
      if (accelerator !== undefined) {
        if (!ACCELERATOR.test(accelerator))
          fail(`"${wing.w}" 의 가속키 "${accelerator}" 는 mod+<소문자> 형식이어야 합니다`);
        const taken = accelerators.get(accelerator);
        if (taken) fail(`가속키 "${accelerator}" 를 "${taken}" 와 "${wing.w}" 가 중복으로 지정했습니다`);
        accelerators.set(accelerator, wing.w);
      }
    }

    if (wing.ioFilter) {
      $assertIoFilter(wing.ioFilter);
      if (RESERVED_FILTER_IDS.has(wing.ioFilter.id))
        fail(`IO 필터 id "${wing.ioFilter.id}" 는 내장 형식에서 예약한 값입니다`);
      const taken = filterIds.get(wing.ioFilter.id);
      if (taken) fail(`IO 필터 id "${wing.ioFilter.id}" 를 ${taken} 와 "${wing.w}" 가 중복으로 지정했습니다`);
      filterIds.set(wing.ioFilter.id, `"${wing.w}"`);
    }
  }

  for (const wing of wings) {
    if (wing.requiresAnyOf && !wing.requiresAnyOf.some((w) => byW.has(w))) {
      fail(`"${wing.w}" 는 [${wing.requiresAnyOf.join(', ')}] 중 하나가 함께 등록되어야 합니다`);
    }
    for (const child of wing.allows ?? []) {
      if (!RESERVED.has(child) && !byType.has(child)) {
        fail(`"${wing.w}" 의 allows 에 모르는 타입 "${child}" 가 있습니다`);
      }
    }
  }

  const lumps: string[] = [];
  const voids: string[] = [];
  const blockHolders: string[] = [];
  const inlineHolders: string[] = [];
  const inlineTerminals: string[] = [];
  const appendices = Object.create(null) as Record<string, HtmlAppendix>;
  const mdAppendices = Object.create(null) as Record<string, MdAppendix>;
  const singleParagraph: string[] = [];
  const isolating: string[] = [];
  const joinOnDelete: string[] = [];
  const noAlign: string[] = [];
  const boolAttrs = new Set<string>();
  const attrSchemas = new Map<string, ReadonlySet<string>>();
  const boolAttrsByType = new Map<string, ReadonlySet<string>>();
  const clearableMarks = new Set<string>();
  const clearableAttrs = new Set<string>();
  const closedAttrs = new Set<string>();
  const repair = Object.create(null) as Record<string, (node: ElementNode) => ElementNode | null>;
  const builders = Object.create(null) as Record<string, HtmlBuilder>;
  const commands = Object.create(null) as Record<string, Command>;
  const rules: RegisteredRule[] = [];
  const attaches: Attach[] = [];
  const escapes = new Map<string, string[]>();
  const doubles = new Map<string, string>();
  const ioFilters: IoFilter[] = [...(extra?.ioFilters ?? [])];
  const mdBuilders = Object.create(null) as Record<string, MdBuilder>;

  const addRepair = (w: string, fns: ((node: ElementNode) => ElementNode | null)[]): void => {
    const chain = fns.filter((fn) => fn !== undefined);
    if (chain.length === 0) return;
    repair[w] = (node) => chain.reduce<ElementNode | null>((acc, fn) => (acc === null ? null : fn(acc)), node);
  };

  for (const wing of wings) {
    const builtinTypes = new Set($builtinAttrTypes(wing) ?? []);
    if (!builtinTypes.has(wing.w) && erectsNode(wing.place)) {
      attrSchemas.set(wing.w, new Set(wing.attrs ?? []));
      boolAttrsByType.set(wing.w, new Set(wing.boolAttrs ?? []));
    }
    if (wing.clearable === true && wing.place === 'mark') {
      clearableMarks.add(wing.w);
    }
    if (wing.clearable === true && wing.place === 'attr' && wing.attrKey) {
      clearableAttrs.add(wing.attrKey);
    }
    for (const w of $builtinAttrTypes(wing) ?? []) {
      if (byType.get(w) === wing) closedAttrs.add(w);
    }
    const inline = $inlineTerminalOf(wing);
    if (inline) {
      inlineTerminals.push(wing.w);
      if (inline.appendix) appendices[wing.w] = inline.appendix;
      if (inline.mdAppendix) mdAppendices[wing.w] = inline.mdAppendix;
    } else if (wing.place === 'void') {
      lumps.push(wing.w);
      voids.push(wing.w);
    }
    if (wing.place === 'container') {
      lumps.push(wing.w);
      (wing.holds === 'inline' ? inlineHolders : blockHolders).push(wing.w);
      if (wing.singleParagraph) singleParagraph.push(wing.w);
      if (wing.isolating) isolating.push(wing.w);
      if (wing.joinOnDelete) joinOnDelete.push(wing.w);
    }
    for (const [part, decl] of Object.entries(wing.parts ?? {})) {
      if (!builtinTypes.has(part)) {
        attrSchemas.set(part, new Set(decl.attrs ?? []));
        boolAttrsByType.set(part, new Set(decl.boolAttrs ?? []));
      }
      (decl.holds === 'inline' ? inlineHolders : blockHolders).push(part);
      if (decl.singleParagraph) singleParagraph.push(part);
      if (decl.isolating) isolating.push(part);
      for (const attr of decl.boolAttrs ?? []) boolAttrs.add(attr);
    }
    for (const attr of wing.boolAttrs ?? []) boolAttrs.add(attr);
    if (wing.noAlign) noAlign.push(wing.w);

    const own: ((node: ElementNode) => ElementNode | null)[] = [];
    if (wing.allows) own.push(allowsRepair(new Set(wing.allows)));
    if (wing.repair) own.push(wing.repair);
    if (erectsNode(wing.place) || wing.place === 'mark') addRepair(wing.w, own);
    for (const [part, fn] of Object.entries(wing.partRepair ?? {})) addRepair(part, [fn]);

    if (wing.toHtml) builders[wing.w] = wing.toHtml;
    for (const [part, builder] of Object.entries(wing.partHtml ?? {})) builders[part] = builder;

    if (wing.toMd) mdBuilders[wing.w] = wing.toMd;
    for (const [part, builder] of Object.entries(wing.partMd ?? {})) mdBuilders[part] = builder;
    if (wing.ioFilter) ioFilters.push(wing.ioFilter);

    for (const [name, command] of Object.entries(wing.commands ?? {})) {
      if (commands[name]) fail(`커맨드 "${name}" 를 wing 둘이 중복으로 지정했습니다`);
      commands[name] = command;
    }
    for (const rule of wing.inputRules ?? []) rules.push({ ...rule, w: wing.w });
    if (wing.attach) attaches.push(wing.attach);
    for (const key of wing.escapeKeys ?? []) {
      const list = escapes.get(key) ?? [];
      list.push(wing.w);
      escapes.set(key, list);
    }
    for (const [key, name] of Object.entries(wing.doubleKeys ?? {})) {
      if (doubles.has(key)) fail(`연타 키 "${key}" 를 wing 둘이 중복으로 지정했습니다`);
      doubles.set(key, name);
    }
  }

  for (const [key, name] of doubles) {
    if (!commands[name] && !CORE_COMMAND_NAMES.has(name))
      fail(`연타 키 "${key}" 가 없는 커맨드 "${name}" 를 참조합니다`);
  }

  const commandScopes = new Map<string, ReadonlySet<string>>();
  for (const [name, command] of Object.entries(commands)) {
    const scopes = wings.flatMap((wing) => [
      ...(wing.scopedCommands?.includes(name) ? [wing.w] : []),
      ...Object.entries(wing.parts ?? {})
        .filter(([, decl]) => decl.scopedCommands?.includes(name))
        .map(([part]) => part),
    ]);
    if (scopes.length > 0) {
      const types = new Set(scopes);
      commandScopes.set(name, types);
      commands[name] = scopeBlockCommand(command, types);
    }
  }

  const referencedCommand = (action: unknown): string | null => {
    const value = action as { readonly kind?: unknown; readonly command?: unknown } | undefined;
    return value && value.kind !== 'mark' && typeof value.command === 'string' ? value.command : null;
  };
  const assertCommand = (owner: string, name: string | null): void => {
    if (name && !commands[name] && !CORE_COMMAND_NAMES.has(name))
      fail(`${owner}가 없는 커맨드 "${name}" 를 참조합니다`);
  };
  for (const wing of wings) {
    for (const button of [wing.button, ...(wing.buttons ?? [])]) {
      assertCommand(`"${wing.w}" button`, referencedCommand(button?.action));
      assertCommand(`"${wing.w}" accelerated button`, referencedCommand(button?.accelerated));
    }
    for (const control of wing.context?.controls ?? []) {
      if (control.kind !== 'lightbox') assertCommand(`"${wing.w}" context "${control.name}"`, control.command);
    }
  }

  const env: EditEnv = {
    lumps: new Set(lumps),
    voids: new Set(voids),
    blockHolders: new Set(blockHolders),
    inlineHolders: new Set(inlineHolders),
    ...(inlineTerminals.length > 0 ? { inlineTerminals: new Set(inlineTerminals) } : {}),
    boolAttrs,
    attrSchemas,
    boolAttrsByType,
    clearableMarks,
    clearableAttrs,
    ...(noAlign.length > 0 ? { noAlign: new Set(noAlign) } : {}),
    ...(Object.keys(repair).length > 0 ? { repair } : {}),
    ...(singleParagraph.length > 0 ? { singleParagraph: new Set(singleParagraph) } : {}),
    ...(isolating.length > 0 ? { isolating: new Set(isolating) } : {}),
    ...(joinOnDelete.length > 0 ? { joinOnDelete: new Set(joinOnDelete) } : {}),
  };
  $closeKnownTypes(env, [P, BR, ...byType.keys()]);
  $closeBuiltinAttrs(env, closedAttrs);
  $collectParagraphTargets(wings, env);
  bindCommandScopes(env, commandScopes);

  const claimers = wings.filter((wing) => wing.claim);
  const claim: ImportOptions['claim'] | undefined =
    claimers.length === 0
      ? undefined
      : (el, inner) => {
          for (const wing of claimers) {
            const taken = wing.claim?.(el, inner);
            if (taken) return taken;
          }
          return null;
        };

  return {
    wings,
    env,
    builders,
    commands,
    claim,
    inputRules: rules,
    attaches,
    escapes,
    doubles,
    ioFilters,
    mdBuilders,
    appendices,
    mdAppendices,
    ownerOf: (typeW) => byType.get(typeW) ?? null,
    wingOf: (w) => byW.get(w) ?? null,
  };
}

export function nabiOptionsOf(
  registry: Registry,
  extra?: NabiOptions & Pick<NabiCoreOptions, 'parseHtml'>,
): NabiCoreOptions {
  return {
    env: registry.env,
    commands: registry.commands,
    builders: registry.builders,
    appendices: registry.appendices,
    ...(registry.claim ? { claim: registry.claim } : {}),
    parseHtml: parseNodes,
    ...(extra ?? {}),
  };
}

type InternalNabiOptions = NabiOptions & RegistryExtra & Pick<NabiCoreOptions, 'parseHtml'>;

function createNabiFromWings(
  wings: readonly Wing[] | { build(): readonly Wing[] },
  extra?: InternalNabiOptions,
): { readonly nabi: Nabi; readonly registry: Registry } {
  const { ioFilters, ...rest } = extra ?? {};
  const registry = makeRegistry('build' in wings ? wings.build() : wings, ioFilters ? { ioFilters } : undefined);
  return { nabi: createNabi(nabiOptionsOf(registry, rest)), registry };
}

export function createNabiWith(
  wings: readonly Wing[] | { build(): readonly Wing[] },
  extra?: NabiOptions & RegistryExtra,
): { readonly nabi: Nabi; readonly registry: Registry } {
  const options: InternalNabiOptions = {
    ...(extra?.doc !== undefined ? { doc: extra.doc } : {}),
    ...(extra?.allowLocalUrls !== undefined ? { allowLocalUrls: extra.allowLocalUrls } : {}),
    ...(extra?.ask !== undefined ? { ask: extra.ask } : {}),
    ...(extra?.toast !== undefined ? { toast: extra.toast } : {}),
    ...(extra?.toastMs !== undefined ? { toastMs: extra.toastMs } : {}),
    ...(extra?.toastMax !== undefined ? { toastMax: extra.toastMax } : {}),
    ...(extra?.onError !== undefined ? { onError: extra.onError } : {}),
    ...(extra?.undoLimit !== undefined ? { undoLimit: extra.undoLimit } : {}),
    ...(extra?.typingMergeMs !== undefined ? { typingMergeMs: extra.typingMergeMs } : {}),
    ...(extra?.locale !== undefined ? { locale: extra.locale } : {}),
    ...(extra?.ioFilters !== undefined ? { ioFilters: extra.ioFilters } : {}),
  };
  return createNabiFromWings(wings, options);
}

export function $createNabiWith(
  wings: readonly Wing[] | { build(): readonly Wing[] },
  extra?: InternalNabiOptions,
): { readonly nabi: Nabi; readonly registry: Registry } {
  return createNabiFromWings(wings, extra);
}

export interface StoredHtmlOptions {
  readonly allowLocalUrls?: boolean;
}

const storedJob = (registry: Registry, options?: StoredHtmlOptions): HtmlOptions => ({
  env: registry.env,
  builders: registry.builders,
  appendices: registry.appendices,
  ...(options?.allowLocalUrls ? { allowLocalUrls: true } : {}),
});

export function renderStoredHtml(json: unknown, registry: Registry, options?: StoredHtmlOptions): string | null {
  return $guarded('renderStoredHtml', null, () => {
    const doc = $fromJson(json, registry.env);
    if (!doc) return null;
    return renderHtml(doc, storedJob(registry, options));
  });
}

export function renderStoredEditorHtml(json: unknown, registry: Registry, options?: StoredHtmlOptions): string | null {
  return $guarded('renderStoredEditorHtml', null, () => {
    const doc = $fromJson(json, registry.env);
    if (!doc) return null;
    return renderEditorHtml(doc, storedJob(registry, options));
  });
}
