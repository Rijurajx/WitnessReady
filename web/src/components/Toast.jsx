import { AnimatePresence, motion } from 'motion/react';
import { createContext, use, useCallback, useRef, useState } from 'react';

const Toasts = createContext(() => {});
export const useToast = () => use(Toasts);

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const timer = useRef(0);
  const show = useCallback((text) => {
    clearTimeout(timer.current);
    setToast({ text, id: Date.now() });
    timer.current = setTimeout(() => setToast(null), 4_500);
  }, []);
  return (
    <Toasts value={show}>
      {children}
      <div className="toasts" role="status">
        <AnimatePresence mode="wait">
          {toast && (
            <motion.p key={toast.id} className="toast" initial={{ opacity: 0, y: 40, scale: 0.7 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }} exit={{ opacity: 0, y: 10, transition: { duration: 0.2 } }}>
              {toast.text}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </Toasts>
  );
}
