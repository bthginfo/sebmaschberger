/* A small namespace-aware XML DOM for tests that run browser code on OOXML in Node: DOMParser.parseFromString,
   getElementsByTagName(NS), children, localName, namespaceURI, attributes and textContent – what the PowerPoint
   import of the Presentation Studio reads. Not a general XML parser (no DTDs, no validation). */

type Attr = { name: string; local: string; ns: string | null; value: string };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (text: string) =>
  text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (match, code: string) =>
    code[0] === "#"
      ? String.fromCodePoint(code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : Number(code.slice(1)))
      : (ENTITIES[code] ?? match),
  );

class XmlText {
  constructor(public data: string) {}
  get textContent() {
    return this.data;
  }
}

class XmlElement {
  readonly children: XmlElement[] = [];
  readonly childNodes: (XmlElement | XmlText)[] = [];
  constructor(
    readonly tagName: string,
    readonly localName: string,
    readonly namespaceURI: string | null,
    private readonly attrs: Attr[],
  ) {}
  get firstElementChild() {
    return this.children[0] ?? null;
  }
  get textContent(): string {
    return this.childNodes.map(node => node.textContent).join("");
  }
  getAttribute(name: string) {
    return this.attrs.find(attr => attr.name === name)?.value ?? null;
  }
  hasAttribute(name: string) {
    return this.attrs.some(attr => attr.name === name);
  }
  getAttributeNS(ns: string | null, local: string) {
    return this.attrs.find(attr => attr.ns === ns && attr.local === local)?.value ?? null;
  }
  getElementsByTagNameNS(ns: string, local: string) {
    return descendants(this).filter(
      el => (ns === "*" || el.namespaceURI === ns) && (local === "*" || el.localName === local),
    );
  }
  getElementsByTagName(name: string) {
    return descendants(this).filter(el => name === "*" || el.tagName === name);
  }
}

function descendants(root: XmlElement) {
  const out: XmlElement[] = [];
  const walk = (el: XmlElement) => {
    for (const child of el.children) {
      out.push(child);
      walk(child);
    }
  };
  walk(root);
  return out;
}

class XmlDocument {
  constructor(readonly documentElement: XmlElement) {}
  getElementsByTagNameNS(ns: string, local: string) {
    const root = this.documentElement;
    return [
      ...((ns === "*" || root.namespaceURI === ns) && (local === "*" || root.localName === local) ? [root] : []),
      ...root.getElementsByTagNameNS(ns, local),
    ];
  }
  getElementsByTagName(name: string) {
    const root = this.documentElement;
    return [...(name === "*" || root.tagName === name ? [root] : []), ...root.getElementsByTagName(name)];
  }
}

const TOKEN =
  /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<!DOCTYPE[^>]*>|<\/([^\s>]+)\s*>|<([^\s/>]+)((?:\s+[^\s=]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
const ATTR = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

export function parseXml(text: string): XmlDocument {
  const stack: { el: XmlElement; ns: Map<string, string> }[] = [];
  let root: XmlElement | null = null;
  const scope = () => stack[stack.length - 1]?.ns ?? new Map([["xml", "http://www.w3.org/XML/1998/namespace"]]);
  for (const match of text.matchAll(TOKEN)) {
    const [, cdata, end, start, attrText, selfClose, chars] = match;
    const parent = stack[stack.length - 1]?.el;
    if (cdata !== undefined || chars !== undefined) {
      if (parent) {
        const node = new XmlText(cdata !== undefined ? cdata : decode(chars));
        parent.childNodes.push(node);
      }
      continue;
    }
    if (end) {
      stack.pop();
      continue;
    }
    if (!start) continue;
    const raw = [...(attrText || "").matchAll(ATTR)].map(m => ({ name: m[1], value: decode(m[2] ?? m[3] ?? "") }));
    const ns = new Map(scope());
    for (const attr of raw) {
      if (attr.name === "xmlns") ns.set("", attr.value);
      else if (attr.name.startsWith("xmlns:")) ns.set(attr.name.slice(6), attr.value);
    }
    const split = (name: string) =>
      name.includes(":") ? [name.slice(0, name.indexOf(":")), name.slice(name.indexOf(":") + 1)] : ["", name];
    const [prefix, local] = split(start);
    const attrs: Attr[] = raw.map(attr => {
      const [p, l] = split(attr.name);
      return {
        name: attr.name,
        local: l,
        ns: attr.name === "xmlns" || p === "xmlns" ? "http://www.w3.org/2000/xmlns/" : p ? (ns.get(p) ?? null) : null,
        value: attr.value,
      };
    });
    const el = new XmlElement(start, local, ns.get(prefix) ?? null, attrs);
    if (parent) {
      parent.children.push(el);
      parent.childNodes.push(el);
    } else if (!root) root = el;
    if (!selfClose) stack.push({ el, ns });
  }
  if (!root) throw new Error("no root element");
  return new XmlDocument(root);
}

export class DOMParser {
  parseFromString(text: string) {
    return parseXml(text);
  }
}
