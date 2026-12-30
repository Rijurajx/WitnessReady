import { PhoneCall } from 'lucide-react';
import { Skeleton } from '../components/Loader.jsx';
import { Button, LoadError } from '../components/ui.jsx';
import { useLoad } from '../lib/api.js';

const pretty = (number) => number.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, '($1) $2-$3');

export function PhoneLine() {
  const { data, error, loading, reload } = useLoad('/info');
  return (
    <div className="page">
      <title>Phone line | WitnessReady</title>
      <h1>Phone line</h1>
      <p className="page-intro">The same hearing, over a regular phone call. No app and no internet needed.</p>
      {error && <LoadError error={error} retry={reload} />}
      {loading && <Skeleton height={260} radius={28} />}
      {data?.phoneNumber && (
        <section className="dial">
          <a href={`tel:${data.phoneNumber}`}>{pretty(data.phoneNumber)}</a>
          <p>Calls last up to 10 minutes. Phone practices don’t appear in your history. Your carrier’s usual rates apply.</p>
          <Button look="glow" size="large" onClick={() => (window.location.href = `tel:${data.phoneNumber}`)}><PhoneCall size={18} aria-hidden="true" /> Call now</Button>
        </section>
      )}
      {data && !data.phoneNumber && (
        <section className="dial">
          <strong className="dial-off">Not open yet</strong>
          <p>The number will show up here once the line is connected. Until then, the practice room runs the same hearing in your browser.</p>
          <Button to="/practice" arrow>Open the practice room</Button>
        </section>
      )}
    </div>
  );
}
