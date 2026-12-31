import { Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { dayAndTime } from '../lib/format.js';
import { deleteOwn } from '../lib/own.js';
import { useToast } from './Toast.jsx';
import { Button } from './ui.jsx';

/** The phone code of someone's own case, with ways to change or delete it. */
export function OwnTools({ own }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const remove = async () => {
    setBusy(true);
    try {
      await deleteOwn();
      toast('Your case is deleted');
    } catch (problem) {
      toast(problem.message);
      setBusy(false);
    }
  };
  return (
    <div className="own-tools">
      <p><strong>{own.code.slice(0, 3)} {own.code.slice(3)}</strong> Your code for the phone line. Deleted {dayAndTime(own.expiresAt)}.</p>
      <div className="actions">
        <Button to="/create?edit" look="soft"><Pencil size={16} aria-hidden="true" /> Edit</Button>
        <Button look="soft" busy={busy} onClick={remove}><Trash2 size={16} aria-hidden="true" /> Delete</Button>
      </div>
    </div>
  );
}
