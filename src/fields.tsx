// A labelled text box, one line or many.
import { useEffect, useId, useRef, type ReactNode } from 'react';

type FieldProps = { label: string; value: string; onChange: (v: string) => void; type?: string; rows?: number; placeholder?: string; hint?: string; inputMode?: 'numeric' | 'email' | 'url'; autoFocus?: boolean; aside?: ReactNode; list?: string[] };
export function Field({ label, value, onChange, type = 'text', rows, hint, aside, list, ...rest }: FieldProps) {
  const id = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const fit = () => { const a = area.current; if (a) { a.style.height = 'auto'; a.style.height = `${a.scrollHeight + 4}px`; } };
    fit();
    const id = requestAnimationFrame(fit); // again once the sheet is on screen
    return () => cancelAnimationFrame(id);
  }, [value]);
  return (
    <div className="field">
      <div className="field-top"><label htmlFor={id}>{label}</label>{aside}</div>
      {rows ? <textarea ref={area} id={id} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} {...rest} />
        : <input id={id} type={type} value={value} list={list?.length ? `${id}-list` : undefined} onChange={(e) => onChange(e.target.value)} {...rest} />}
      {list && list.length > 0 && <datalist id={`${id}-list`}>{list.map((x) => <option key={x} value={x} />)}</datalist>}
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}
