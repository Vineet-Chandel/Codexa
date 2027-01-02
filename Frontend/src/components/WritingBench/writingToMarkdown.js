function wrapWithMarks(text, marks = []) {
    return marks.reduce((acc, mark) => {
        switch (mark.type) {
            case "code":
                return `\`${acc}\``;
            case "bold":
                return `**${acc}**`;
            case "italic":
                return `*${acc}*`;
            case "strike":
                return `~~${acc}~~`;
            case "underline":
                return `<u>${acc}</u>`;
            default:
                return acc;
        }
    }, text);
}

function serializeInlines(nodes = []) {
    return nodes
        .map((node) => {
            if (!node) return "";
            if (node.type === "text") {
                return wrapWithMarks(node.text ?? "", node.marks);
            }
            if (node.type === "hardBreak") {
                return "\n";
            }
            if (node.type === "dateStamp") {
                const date = String(node.attrs?.date ?? "").replace(/"/g, "");
                const label = String(node.attrs?.label ?? date).replace(/[<>]/g, "");
                return `<time datetime="${date}">${label}</time>`;
            }
            return "";
        })
        .join("");
}

function serializeListItems(items = [], markerFn, indent = "") {
    return items
        .map((item, idx) => {
            const marker = markerFn(item, idx);
            const children = item.content ?? [];
            const lines = [];
            children.forEach((child, childIdx) => {
                if (childIdx === 0 && child.type === "paragraph") {
                    const text = serializeInlines(child.content);
                    const subLines = text.split("\n");
                    lines.push(`${indent}${marker}${subLines[0] ?? ""}`);
                    for (let k = 1; k < subLines.length; k++) {
                        lines.push(`${indent}${" ".repeat(marker.length)}${subLines[k]}`);
                    }
                } else {
                    const nested = serializeBlock(child, `${indent}  `);
                    if (nested) lines.push(nested);
                }
            });
            return lines.join("\n");
        })
        .join("\n");
}

function serializeTable(node) {
    const rows = node.content ?? [];
    if (rows.length === 0) return "";
    const matrix = rows.map((row) =>
        (row.content ?? []).map((cell) => {
            const text = (cell.content ?? [])
                .map((child) => serializeBlock(child, ""))
                .filter(Boolean)
                .join("<br>")
                .replace(/\n+/g, "<br>")
                .replace(/\|/g, "\\|")
                .trim();
            return text;
        }),
    );
    const colCount = Math.max(1, ...matrix.map((r) => r.length));
    const pad = (r) => Array.from({ length: colCount }, (_, i) => r[i] ?? "");
    const header = pad(matrix[0]);
    const separator = Array.from({ length: colCount }, () => "---");
    const lines = [
        `| ${header.join(" | ")} |`,
        `| ${separator.join(" | ")} |`,
        ...matrix.slice(1).map((r) => `| ${pad(r).join(" | ")} |`),
    ];
    return lines.join("\n");
}

function serializeBlock(node, indent = "") {
    if (!node) return "";
    switch (node.type) {
        case "paragraph":
            return serializeInlines(node.content)
                .split("\n")
                .map((line) => `${indent}${line}`)
                .join("\n");
        case "heading": {
            const level = Math.min(3, Math.max(1, Number(node.attrs?.level) || 1));
            return `${indent}${"#".repeat(level)} ${serializeInlines(node.content)}`;
        }
        case "bulletList":
            return serializeListItems(node.content, () => "- ", indent);
        case "orderedList": {
            const start = Math.max(1, Number(node.attrs?.start) || 1);
            return serializeListItems(node.content, (_, idx) => `${start + idx}. `, indent);
        }
        case "checklist":
            return serializeListItems(
                node.content,
                (item) => (item.attrs?.checked ? "- [x] " : "- [ ] "),
                indent,
            );
        case "blockquote": {
            const inner = (node.content ?? []).map((child) => serializeBlock(child, "")).join("\n\n");
            return inner
                .split("\n")
                .map((line) => `${indent}> ${line}`)
                .join("\n");
        }
        case "callout": {
            const inner = (node.content ?? []).map((child) => serializeBlock(child, "")).join("\n\n");
            const lines = inner.split("\n");
            return [`${indent}> [!NOTE]`, ...lines.map((line) => `${indent}> ${line}`)].join("\n");
        }
        case "disclosure": {
            const [first, ...rest] = node.content ?? [];
            const title = first?.type === "disclosureTitle" ? serializeInlines(first.content).trim() || "Details" : "Details";
            const body = (first?.type === "disclosureTitle" ? rest : node.content ?? [])
                .map((child) => serializeBlock(child, ""))
                .filter(Boolean)
                .join("\n\n");
            return `${indent}<details>\n${indent}<summary>${title}</summary>\n${body ? `${body}\n` : ""}${indent}</details>`;
        }
        case "codeBlock": {
            const lang = node.attrs?.language ? String(node.attrs.language).trim() : "";
            const code = (node.content ?? []).map((c) => c.text ?? "").join("");
            return `${indent}\`\`\`${lang}\n${code}\n${indent}\`\`\``;
        }
        case "table":
            return serializeTable(node);
        case "horizontalRule":
            return `${indent}---`;
        default:
            return Array.isArray(node.content)
                ? node.content.map((child) => serializeBlock(child, indent)).join("\n\n")
                : "";
    }
}

/**
 * Serializes a TipTap/WritingBench JSON document to lossless Markdown compatible with
 * CodeSarthi's string-based MongoDB description/about fields.
 */
export function writingDocumentToMarkdown(doc) {
    if (!doc || doc.type !== "doc" || !Array.isArray(doc.content)) return "";
    const out = doc.content.map((node) => serializeBlock(node, ""));
    while (out.length > 0 && out[out.length - 1] === "") out.pop();
    return out.join("\n\n");
}
