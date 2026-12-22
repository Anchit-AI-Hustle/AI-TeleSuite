/**
 * The small Handlebars subset the prompts use: {{#each}}, {{#if}}/{{else}},
 * {{value}} and {{{value}}}, nested to any depth.
 *
 * The template is parsed once and values are only ever printed, so text a
 * customer typed ("$&", "{{/if}}") is never read as template syntax.
 */
export type TemplateContext = Record<string, unknown>;

type Node =
  | { kind: 'text'; text: string }
  | { kind: 'value'; path: string }
  | { kind: 'if' | 'each'; path: string; body: Node[]; otherwise: Node[] };

const isObject = (value: unknown): value is TemplateContext =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function resolvePath(path: string, context: TemplateContext): unknown {
  let current: unknown = context;
  for (const segment of path.split('.').map((s) => s.trim()).filter(Boolean)) {
    if (Array.isArray(current)) {
      current = segment === 'length' ? current.length : (current as unknown[])[Number(segment)];
    } else if (isObject(current)) {
      current = Object.hasOwn(current, segment) ? current[segment] : undefined;
    } else {
      return undefined;
    }
  }
  return current;
}

function format(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.map(format).join(', ');
  return typeof value === 'object' ? JSON.stringify(value) : String(value as string | number | boolean);
}

function parse(template: string): Node[] {
  const root: Node[] = [];
  const open: Array<{ node: Extract<Node, { body: Node[] }>; parent: Node[] }> = [];
  let target = root;
  let last = 0;

  for (const match of template.matchAll(/{{{\s*([^{}]+?)\s*}}}|{{\s*([^{}]+?)\s*}}/g)) {
    if (match.index > last) target.push({ kind: 'text', text: template.slice(last, match.index) });
    last = match.index + match[0].length;

    const tag = match[1] ?? match[2];
    const block = match[2] === undefined ? null : /^#(if|each)\s+(.+)$/.exec(tag);
    if (block) {
      const node = { kind: block[1] as 'if' | 'each', path: block[2], body: [], otherwise: [] };
      target.push(node);
      open.push({ node, parent: target });
      target = node.body;
    } else if (tag === 'else') {
      const current = open.at(-1);
      if (!current) throw new Error('Prompt template: {{else}} outside a block');
      target = current.node.otherwise;
    } else if (tag === '/if' || tag === '/each') {
      const current = open.pop();
      if (!current || `/${current.node.kind}` !== tag) throw new Error(`Prompt template: unexpected {{${tag}}}`);
      target = current.parent;
    } else {
      target.push({ kind: 'value', path: tag });
    }
  }
  if (open.length) throw new Error(`Prompt template: {{#${open.at(-1)!.node.kind}}} is not closed`);
  if (last < template.length) root.push({ kind: 'text', text: template.slice(last) });
  return root;
}

function print(nodes: Node[], context: TemplateContext): string {
  return nodes
    .map((node) => {
      if (node.kind === 'text') return node.text;
      const value = resolvePath(node.path, context);
      if (node.kind === 'value') return format(value);
      const truthy = Array.isArray(value) ? value.length > 0 : Boolean(value);
      if (!truthy) return print(node.otherwise, context);
      if (node.kind === 'if') return print(node.body, context);
      if (!Array.isArray(value)) return '';
      return value
        .map((item: unknown, index) =>
          print(node.body, { ...context, ...(isObject(item) ? item : {}), this: item, '@index': index })
        )
        .join('');
    })
    .join('');
}

export function renderTemplate(template: string, context: TemplateContext): string {
  return print(parse(template), context);
}
