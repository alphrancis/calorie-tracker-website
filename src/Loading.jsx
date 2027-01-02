import { Component, useEffect, useState } from 'react';

export function Loading() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 6000);
    return () => clearTimeout(t);
  }, []);
  return <main className="message" role="status"><i className="spin" /><p>{slow ? 'Still connecting. Check your internet connection.' : 'Loading your records'}</p></main>;
}

/** Shown in place of a page whose file could not be loaded. */
export class LoadBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="message" role="alert">
      <p>Could not open this page. Check your connection and try again.</p>
      <button className="btn" onClick={() => location.reload()}>Reload</button>
    </main>;
  }
}
