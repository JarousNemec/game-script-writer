// Úprava poznámky na mapě: nadpis, lišta formátování (markdown) a text.
import { useEffect, useRef } from 'react';
import { applyFormat, type MarkdownFormat } from '../../../../shared/src/index.ts';
import styles from './maps.module.scss';

const TOOLS: { format: MarkdownFormat; label: string; title: string }[] = [
  { format: 'h1', label: 'H1', title: 'Heading' },
  { format: 'h2', label: 'H2', title: 'Subheading' },
  { format: 'bold', label: 'B', title: 'Bold (Ctrl+B)' },
  { format: 'italic', label: 'I', title: 'Italic (Ctrl+I)' },
  { format: 'bullet', label: '•', title: 'Bullet list' },
  { format: 'numbered', label: '1.', title: 'Numbered list' },
  { format: 'checklist', label: '☐', title: 'Checklist' },
  { format: 'link', label: 'Link', title: 'Link' },
  { format: 'code', label: '</>', title: 'Code' },
];

interface Props {
  title: string;
  text: string;
  onChange: (patch: { title?: string; text?: string }) => void;
  onDone: () => void;
}

export function NoteEditor({ title, text, onChange, onDone }: Props) {
  const textRef = useRef<HTMLTextAreaElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => textRef.current?.focus(), []);

  // Klik mimo poznámku editaci ukončí.
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) onDone();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [onDone]);

  const format = (f: MarkdownFormat) => {
    const el = textRef.current;
    if (!el) return;
    const result = applyFormat(text, el.selectionStart, el.selectionEnd, f);
    onChange({ text: result.text });
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(result.selectionStart, result.selectionEnd);
    });
  };

  return (
    <div ref={rootRef} className={`nodrag nowheel ${styles.noteEditor}`}>
      <input
        className={styles.noteTitleInput}
        placeholder="Title"
        value={title}
        onChange={(e) => onChange({ title: e.target.value })}
      />
      <div className={styles.noteToolbar}>
        {TOOLS.map((t) => (
          <button
            key={t.format}
            type="button"
            title={t.title}
            // mousedown by vzal textovému poli výběr, proto preventDefault
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => format(t.format)}
          >
            {t.label}
          </button>
        ))}
        <span style={{ flex: 1 }} />
        <button type="button" className={styles.noteDone} onClick={onDone}>
          Done
        </button>
      </div>
      <textarea
        ref={textRef}
        className={styles.noteTextarea}
        value={text}
        placeholder="Write here… (Markdown)"
        onChange={(e) => onChange({ text: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onDone();
          if (e.ctrlKey || e.metaKey) {
            if (e.key.toLowerCase() === 'b') {
              e.preventDefault();
              format('bold');
            } else if (e.key.toLowerCase() === 'i') {
              e.preventDefault();
              format('italic');
            }
          }
        }}
      />
    </div>
  );
}
