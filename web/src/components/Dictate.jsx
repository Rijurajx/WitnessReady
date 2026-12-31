import { Mic, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { canListen, listen } from '../lib/speech.js';
import { useToast } from './Toast.jsx';

/** Types what someone says into a text box, until they press it again. */
export function Dictate({ value, onChange, label }) {
  const [on, setOn] = useState(false);
  const stop = useRef(null);
  const toast = useToast();
  useEffect(() => () => stop.current?.(), []);
  if (!canListen) return null;
  const hear = (before) => {
    const join = (text) => (before.trim() ? `${before.trimEnd()} ${text}` : text);
    stop.current = listen({
      onText: (text) => onChange(join(text)),
      onDone: (text) => {
        onChange(join(`${text}.`));
        hear(join(`${text}.`)); // a pause ends the sentence, not the dictation
      },
      onError: () => {
        stop.current = null;
        setOn(false);
        toast('The microphone isn’t available here. You can type instead.');
      },
    });
  };
  const toggle = () => {
    if (on) stop.current?.();
    else hear(value);
    setOn(!on);
  };
  return (
    <button type="button" className="chip dictate" aria-pressed={on} onClick={toggle}>
      {on ? <Square size={14} aria-hidden="true" /> : <Mic size={16} aria-hidden="true" />} {on ? 'Stop' : 'Speak'}<span className="sr-only"> {label}</span>
    </button>
  );
}
