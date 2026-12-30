import { Rings } from '../components/Rings.jsx';
import { Button, Glass } from '../components/ui.jsx';
import { useScene } from '../lib/scene.js';

export function NotFound() {
  useScene('referee');
  return (
    <main className="center-stage">
      <title>Page not found | WitnessReady</title>
      <Glass className="panel is-centered">
        <Rings count={5} active={0} />
        <h1>No one by that name is on the line</h1>
        <p>This page doesn’t exist, or it moved.</p>
        <Button to="/" arrow>Go to the home page</Button>
      </Glass>
    </main>
  );
}
