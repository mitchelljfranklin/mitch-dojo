import { Document, Link, Page, Text, View } from "@react-pdf/renderer";
import { marked, type MarkedToken, type Token, type Tokens } from "marked";

import { PdfBrandHeader, pdfStyles, type PdfBrand } from "./brand";
import type { AgreementPdfLabels } from "./labels";

export type AgreementSignature = {
  signedByName: string;
  signedAt: Date;
};

export type AgreementInline = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
  code?: boolean;
  href?: string;
};

export type AgreementListItem = {
  content: AgreementInline[];
  depth: number;
  marker: string;
};

export type AgreementBlock =
  | { type: "heading"; depth: number; content: AgreementInline[] }
  | { type: "paragraph"; content: AgreementInline[] }
  | {
      type: "list";
      ordered: boolean;
      start: number;
      items: AgreementListItem[];
    }
  | { type: "quote"; content: AgreementInline[] }
  | { type: "code"; text: string }
  | { type: "divider" }
  | {
      type: "table";
      header: AgreementInline[][];
      rows: AgreementInline[][][];
    };

export type AgreementPdfInput = {
  documentTitle: string;
  version: number;
  bodyMarkdown: string;
  studentName: string;
  orgName: string;
  signature?: AgreementSignature | null;
};

export type AgreementPdfData = AgreementPdfInput & {
  blocks: AgreementBlock[];
};

type InlineStyle = Omit<AgreementInline, "text">;

const HTML_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&#x27;": "'",
  "&nbsp;": " ",
};

function decodeEntities(text: string): string {
  return text.replace(
    /&(?:amp|lt|gt|quot|#39|#x27|nbsp);/g,
    (entity) => HTML_ENTITIES[entity] ?? entity,
  );
}

function toInline(
  tokens: Token[] | undefined,
  style: InlineStyle = {},
): AgreementInline[] {
  if (!tokens) return [];

  const parts: AgreementInline[] = [];

  for (const token of tokens) {
    switch (token.type) {
      case "text":
        if (token.tokens?.length) {
          parts.push(...toInline(token.tokens, style));
        } else {
          parts.push({ text: decodeEntities(token.text), ...style });
        }
        break;
      case "escape":
        parts.push({ text: token.text, ...style });
        break;
      case "strong":
        parts.push(...toInline(token.tokens, { ...style, bold: true }));
        break;
      case "em":
        parts.push(...toInline(token.tokens, { ...style, italic: true }));
        break;
      case "del":
        parts.push(...toInline(token.tokens, { ...style, strike: true }));
        break;
      case "codespan":
        parts.push({ text: token.text, ...style, code: true });
        break;
      case "link": {
        const href = decodeEntities(token.href);
        const safeHref = /^(?:https?:|mailto:)/i.test(href) ? href : undefined;
        parts.push(...toInline(token.tokens, { ...style, href: safeHref }));
        break;
      }
      case "br":
        parts.push({ text: "\n", ...style });
        break;
      case "image":
        // react-pdf cannot fetch arbitrary remote images here; keep the alt
        // text so nothing disappears silently.
        parts.push({ text: token.text || token.href, ...style });
        break;
      default:
        if ("text" in token && typeof token.text === "string") {
          parts.push({ text: decodeEntities(token.text), ...style });
        }
    }
  }

  return parts.filter((part) => part.text.length > 0);
}

function collectListItems(
  token: Tokens.List,
  depth: number,
  items: AgreementListItem[],
): void {
  const start = typeof token.start === "number" ? token.start : 1;

  for (const [index, item] of token.items.entries()) {
    const content: AgreementInline[] = [];
    const children = item.tokens as MarkedToken[];

    if (item.task) {
      content.push({ text: item.checked ? "☑ " : "☐ " });
    }

    for (const child of children) {
      if (child.type === "text" || child.type === "paragraph") {
        content.push(...toInline(child.tokens));
      } else if (
        child.type !== "list" &&
        "text" in child &&
        typeof child.text === "string"
      ) {
        content.push({ text: decodeEntities(child.text) });
      }
    }

    items.push({
      content,
      depth,
      marker: item.task ? "" : token.ordered ? `${start + index}.` : "•",
    });

    for (const child of children) {
      if (child.type === "list") {
        collectListItems(child, depth + 1, items);
      }
    }
  }
}

function appendQuoteList(list: Tokens.List, content: AgreementInline[]): void {
  for (const item of list.items) {
    content.push(
      { text: "\n" },
      { text: item.task ? (item.checked ? "☑ " : "☐ ") : "• " },
    );
    for (const child of item.tokens as MarkedToken[]) {
      if (child.type === "text" || child.type === "paragraph") {
        content.push(...toInline(child.tokens));
      }
    }
  }
}

// Parses the Markdown we already accept in the document editor into a small
// block model the PDF renderer can lay out. Markdown features beyond this
// subset (raw HTML, images, task lists) degrade to readable text rather than
// disappearing.
export function parseAgreementMarkdown(markdown: string): AgreementBlock[] {
  const blocks: AgreementBlock[] = [];

  for (const token of marked.lexer(markdown) as MarkedToken[]) {
    switch (token.type) {
      case "heading":
        blocks.push({
          type: "heading",
          depth: token.depth,
          content: toInline(token.tokens),
        });
        break;
      case "paragraph":
      case "text":
        blocks.push({ type: "paragraph", content: toInline(token.tokens) });
        break;
      case "html":
        blocks.push({ type: "paragraph", content: [{ text: token.text }] });
        break;
      case "list": {
        const items: AgreementListItem[] = [];
        collectListItems(token, 0, items);
        blocks.push({
          type: "list",
          ordered: token.ordered,
          start: typeof token.start === "number" ? token.start : 1,
          items,
        });
        break;
      }
      case "blockquote": {
        const content: AgreementInline[] = [];
        for (const child of token.tokens as MarkedToken[]) {
          if (child.type === "paragraph" || child.type === "text") {
            if (content.length > 0) content.push({ text: "\n" });
            content.push(...toInline(child.tokens));
          } else if (child.type === "list") {
            appendQuoteList(child, content);
          }
        }
        blocks.push({ type: "quote", content });
        break;
      }
      case "code":
        blocks.push({ type: "code", text: token.text });
        break;
      case "hr":
        blocks.push({ type: "divider" });
        break;
      case "table":
        blocks.push({
          type: "table",
          header: token.header.map((cell) => toInline(cell.tokens)),
          rows: token.rows.map((row) =>
            row.map((cell) => toInline(cell.tokens)),
          ),
        });
        break;
      default:
        break;
    }
  }

  return blocks;
}

export function shapeAgreementPdf(input: AgreementPdfInput): AgreementPdfData {
  return { ...input, blocks: parseAgreementMarkdown(input.bodyMarkdown) };
}

function headingSize(depth: number): number {
  if (depth <= 1) return 16;
  if (depth === 2) return 13;
  return 11;
}

function inlineNodes(content: AgreementInline[], keyPrefix: string) {
  return content.map((part, index) => {
    const style: InlineStyle = {};
    if (part.bold) style.bold = true;
    if (part.italic) style.italic = true;
    if (part.strike) style.strike = true;
    if (part.code) style.code = true;

    const textStyle = {
      fontWeight: style.bold ? ("bold" as const) : ("normal" as const),
      fontStyle: style.italic ? ("italic" as const) : ("normal" as const),
      textDecoration: style.strike ? ("line-through" as const) : undefined,
      fontFamily: style.code ? "Courier" : undefined,
    };

    if (part.href) {
      return (
        <Link
          key={`${keyPrefix}-${index}`}
          src={part.href}
          style={[textStyle, { color: "#1d4ed8", textDecoration: "underline" }]}
        >
          {part.text}
        </Link>
      );
    }

    return (
      <Text key={`${keyPrefix}-${index}`} style={textStyle}>
        {part.text}
      </Text>
    );
  });
}

function AgreementBlockView({
  block,
  index,
}: {
  block: AgreementBlock;
  index: number;
}) {
  switch (block.type) {
    case "heading":
      return (
        <Text
          style={{
            fontWeight: "bold",
            fontSize: headingSize(block.depth),
            marginTop: index === 0 ? 0 : 10,
          }}
        >
          {inlineNodes(block.content, `h-${index}`)}
        </Text>
      );
    case "paragraph":
      return (
        <Text style={{ fontSize: 10, lineHeight: 1.5 }}>
          {inlineNodes(block.content, `p-${index}`)}
        </Text>
      );
    case "list":
      return (
        <View style={{ gap: 3 }}>
          {block.items.map((item, itemIndex) => (
            <View
              key={itemIndex}
              style={{
                flexDirection: "row",
                gap: 4,
                marginLeft: item.depth * 12,
              }}
            >
              <Text style={{ fontSize: 10, width: 16 }}>{item.marker}</Text>
              <Text style={{ fontSize: 10, lineHeight: 1.5, flex: 1 }}>
                {inlineNodes(item.content, `li-${index}-${itemIndex}`)}
              </Text>
            </View>
          ))}
        </View>
      );
    case "quote":
      return (
        <View
          style={{
            borderLeftWidth: 2,
            borderLeftColor: "#a1a1aa",
            paddingLeft: 8,
          }}
        >
          <Text style={{ fontSize: 10, lineHeight: 1.5, fontStyle: "italic" }}>
            {inlineNodes(block.content, `q-${index}`)}
          </Text>
        </View>
      );
    case "code":
      return (
        <View style={{ backgroundColor: "#f4f4f5", padding: 6 }}>
          <Text style={{ fontFamily: "Courier", fontSize: 9 }}>
            {block.text}
          </Text>
        </View>
      );
    case "divider":
      return (
        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: "#d4d4d8",
            marginVertical: 4,
          }}
        />
      );
    case "table": {
      const rows = [
        { header: true, cells: block.header },
        ...block.rows.map((cells) => ({ header: false, cells })),
      ];
      return (
        <View style={{ borderWidth: 1, borderColor: "#d4d4d8" }}>
          {rows.map((row, rowIndex) => (
            <View key={rowIndex} style={{ flexDirection: "row" }}>
              {row.cells.map((cell, cellIndex) => (
                <View
                  key={cellIndex}
                  style={{
                    flex: 1,
                    padding: 4,
                    borderColor: "#e4e4e7",
                    borderRightWidth:
                      cellIndex === row.cells.length - 1 ? 0 : 1,
                    borderTopWidth: rowIndex === 0 ? 0 : 1,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 9,
                      fontWeight: row.header ? "bold" : "normal",
                    }}
                  >
                    {inlineNodes(cell, `t-${index}-${rowIndex}-${cellIndex}`)}
                  </Text>
                </View>
              ))}
            </View>
          ))}
        </View>
      );
    }
  }
}

export function AgreementPdfDocument({
  brand,
  data,
  labels,
}: {
  brand: PdfBrand;
  data: AgreementPdfData;
  labels: AgreementPdfLabels;
}) {
  const signedOn =
    data.signature && Number.isFinite(data.signature.signedAt.getTime())
      ? new Intl.DateTimeFormat(labels.locale, {
          dateStyle: "medium",
        }).format(data.signature.signedAt)
      : null;

  return (
    <Document
      title={`${data.documentTitle} — ${data.studentName}`}
      author={brand.orgName}
    >
      <Page
        size="A4"
        style={[
          pdfStyles.page,
          { fontFamily: labels.fontFamily, direction: labels.direction },
        ]}
      >
        <PdfBrandHeader brand={brand} />

        <Text style={{ fontWeight: "bold", fontSize: 16 }}>
          {data.documentTitle}
        </Text>
        <Text style={pdfStyles.muted}>{labels.versionLine(data.version)}</Text>

        <View style={{ marginTop: 12, gap: 8 }}>
          {data.blocks.map((block, index) => (
            <AgreementBlockView key={index} block={block} index={index} />
          ))}
        </View>

        <View style={{ marginTop: 32, gap: 24 }}>
          <View>
            <Text style={pdfStyles.muted}>
              {labels.member} — {data.studentName}
            </Text>
            {data.signature ? (
              <Text style={{ marginTop: 18, fontSize: 12, fontWeight: "bold" }}>
                {data.signature.signedByName}
              </Text>
            ) : (
              <View
                style={{
                  borderBottomWidth: 1,
                  borderBottomColor: "#71717a",
                  width: 240,
                  marginTop: 18,
                }}
              />
            )}
            <Text style={[pdfStyles.muted, { fontSize: 8 }]}>
              {labels.signature}
            </Text>
          </View>
          <View>
            <Text style={pdfStyles.muted}>
              {data.signature ? labels.dateSigned : labels.date}
            </Text>
            {signedOn ? (
              <Text style={{ marginTop: 18, fontSize: 12 }}>{signedOn}</Text>
            ) : (
              <View
                style={{
                  borderBottomWidth: 1,
                  borderBottomColor: "#71717a",
                  width: 240,
                  marginTop: 18,
                }}
              />
            )}
          </View>
        </View>

        <Text style={pdfStyles.footer} fixed>
          {labels.footer(
            data.orgName,
            data.documentTitle,
            data.version,
            data.studentName,
          )}
        </Text>
      </Page>
    </Document>
  );
}
