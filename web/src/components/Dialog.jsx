import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';

/** A modal built on the browser’s own dialog, so focus and Escape work. */
export function Dialog({ title, open, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    if (open && !ref.current.open) ref.current.showModal();
    if (!open && ref.current.open) ref.current.close();
  }, [open]);
  return (
    <dialog ref={ref} className="dialog" onClose={onClose} onClick={(event) => event.target === ref.current && onClose()} aria-label={title}>
      {open && (
        <div className="dialog-body">
          <header>
            <h2>{title}</h2>
            <button type="button" className="icon-button" onClick={onClose} aria-label="Close"><X size={18} strokeWidth={1.5} /></button>
          </header>
          {children}
        </div>
      )}
    </dialog>
  );
}
