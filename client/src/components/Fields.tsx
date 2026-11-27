// Formulářová pole s popiskem. onChange dostává rovnou hodnotu, ne událost.
import type { ReactNode } from 'react';

interface FieldProps {
  label?: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
  // Skupina víc prvků (tlačítka, čipy) – <label> by klik přeposlal prvnímu tlačítku, proto <div>.
  group?: boolean;
}

export function Field({ label, hint, children, className, group }: FieldProps) {
  const Tag = group ? 'div' : 'label';
  return (
    <Tag className={`field ${className ?? ''}`}>
      {label && <span className="label">{label}</span>}
      {children}
      {hint && <span className="hint">{hint}</span>}
    </Tag>
  );
}

interface TextFieldProps {
  label?: string;
  hint?: ReactNode;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  className?: string;
}

export function TextField({ label, hint, value, onChange, placeholder, autoFocus, className }: TextFieldProps) {
  return (
    <Field label={label} hint={hint} className={className}>
      <input
        className="input"
        value={value}
        placeholder={placeholder}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

interface TextAreaProps extends TextFieldProps {
  rows?: number;
}

export function TextArea({ label, hint, value, onChange, placeholder, rows = 3, className }: TextAreaProps) {
  return (
    <Field label={label} hint={hint} className={className}>
      <textarea
        className="textarea"
        value={value}
        rows={rows}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

interface NumberFieldProps {
  label?: string;
  hint?: ReactNode;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
}

export function NumberField({ label, hint, value, onChange, min, max }: NumberFieldProps) {
  return (
    <Field label={label} hint={hint}>
      <input
        className="input"
        type="number"
        value={value}
        min={min}
        max={max}
        onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))}
      />
    </Field>
  );
}

export interface Option {
  value: string;
  label: string;
}

interface SelectFieldProps {
  label?: string;
  hint?: ReactNode;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  // Text první prázdné volby; když chybí, prázdná volba se nenabízí.
  emptyLabel?: string;
}

export function SelectField({ label, hint, value, options, onChange, emptyLabel }: SelectFieldProps) {
  return (
    <Field label={label} hint={hint}>
      <select className="select" value={value} onChange={(e) => onChange(e.target.value)}>
        {emptyLabel !== undefined && <option value="">{emptyLabel}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}
