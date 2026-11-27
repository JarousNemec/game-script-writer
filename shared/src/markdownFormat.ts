// Lišta formátování poznámek: vloží markdownovou značku kolem výběru nebo na začátek řádků.

export type MarkdownFormat = 'h1' | 'h2' | 'bold' | 'italic' | 'bullet' | 'numbered' | 'checklist' | 'link' | 'code';

export interface FormatResult {
  text: string;
  selectionStart: number;
  selectionEnd: number;
}

const LINE_PREFIX: Partial<Record<MarkdownFormat, string>> = {
  h1: '# ',
  h2: '## ',
  bullet: '- ',
  checklist: '- [ ] ',
};

const WRAP: Partial<Record<MarkdownFormat, [string, string, string]>> = {
  // [před, za, text, když není nic vybráno]
  bold: ['**', '**', 'bold text'],
  italic: ['_', '_', 'italic text'],
  code: ['`', '`', 'code'],
};

const EXISTING_PREFIX = /^(#{1,6} |- \[[ xX]\] |[-*+] |\d+\. )/;

export function applyFormat(text: string, selectionStart: number, selectionEnd: number, format: MarkdownFormat): FormatResult {
  const wrap = WRAP[format];
  if (wrap) {
    const [before, after, placeholder] = wrap;
    const selected = text.slice(selectionStart, selectionEnd) || placeholder;
    const next = text.slice(0, selectionStart) + before + selected + after + text.slice(selectionEnd);
    const start = selectionStart + before.length;
    return { text: next, selectionStart: start, selectionEnd: start + selected.length };
  }

  if (format === 'link') {
    const selected = text.slice(selectionStart, selectionEnd) || 'link text';
    const inserted = `[${selected}](https://)`;
    const next = text.slice(0, selectionStart) + inserted + text.slice(selectionEnd);
    // Kurzor na adresu, ať jde rovnou napsat.
    const urlStart = selectionStart + selected.length + 3;
    return { text: next, selectionStart: urlStart, selectionEnd: urlStart + 8 };
  }

  // Řádkové formáty: platí pro všechny řádky ve výběru; původní značka řádku se nahradí.
  const lineStart = text.lastIndexOf('\n', selectionStart - 1) + 1;
  const nextBreak = text.indexOf('\n', selectionEnd);
  const lineEnd = nextBreak === -1 ? text.length : nextBreak;
  const lines = text.slice(lineStart, lineEnd).split('\n');
  const formatted = lines.map((line, index) => {
    const bare = line.replace(EXISTING_PREFIX, '');
    const prefix = format === 'numbered' ? `${index + 1}. ` : (LINE_PREFIX[format] ?? '');
    // Stejná značka podruhé = vypnout.
    return line.startsWith(prefix) && format !== 'numbered' ? bare : prefix + bare;
  });
  const block = formatted.join('\n');
  const next = text.slice(0, lineStart) + block + text.slice(lineEnd);
  return { text: next, selectionStart: lineStart, selectionEnd: lineStart + block.length };
}
