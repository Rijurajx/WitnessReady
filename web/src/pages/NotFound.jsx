import { Orb } from '../components/Orb.jsx';
import { Button, Logo } from '../components/ui.jsx';

export function NotFound() {
  return (
    <main className="lost">
      <title>Page not found | WitnessReady</title>
      <Logo />
      <div className="lost-orb"><Orb speaker="referee" mode="idle" /></div>
      <h1>No one by that name is on the line</h1>
      <p>This page doesn’t exist, or it moved.</p>
      <Button to="/" arrow>Go to the home page</Button>
    </main>
  );
}
