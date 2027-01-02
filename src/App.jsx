import { lazy, Suspense, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, configured } from './lib/firebase.js';
import { useRoute } from './lib/router.js';
import { LoadBoundary, Loading } from './Loading.jsx';

const Tracker = lazy(() => import('./Tracker.jsx'));
const Auth = lazy(() => import('./screens/Auth.jsx'));
const Landing = lazy(() => import('./screens/Landing.jsx'));

export default function App() {
  const { path } = useRoute();
  const [user, setUser] = useState();
  useEffect(() => {
    if (!configured) return;
    let signedIn = false;
    return onAuthStateChanged(auth, next => {
      if (!next && signedIn) {
        setUser(undefined);
        import('./lib/store.jsx').then(m => m.leave());
        return;
      }
      signedIn = !!next;
      setUser(next);
    });
  }, []);
  if (!configured)
    return <main className="message"><h1>Database not connected</h1><p>Follow "Go live" in website/README.md to connect Firebase.</p></main>;
  if (user === undefined) return <Loading />;
  return <LoadBoundary><Suspense fallback={<Loading />}>
    {user ? <Tracker key={user.uid} user={user} />
      : path === '/signup' || path === '/login' ? <Auth key={path} start={path === '/login' ? 'in' : 'up'} />
      : <Landing />}
  </Suspense></LoadBoundary>;
}
