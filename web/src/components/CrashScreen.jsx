import { Component } from 'react';

/** Shown if the page itself breaks, or a new version was published while it was open. */
export class CrashScreen extends Component {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <main className="lost" role="alert">
        <h1>Something broke on this page</h1>
        <p>Reloading usually fixes it. Nothing you said was saved.</p>
        <button type="button" className="button solid" onClick={() => window.location.assign('/')}>Reload</button>
      </main>
    );
  }
}
