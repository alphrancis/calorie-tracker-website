import { GoogleAuthProvider, createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup } from 'firebase/auth';
import { useState } from 'react';
import { FcGoogle } from 'react-icons/fc';
import { MdFlag, MdMailOutline, MdMonitorWeight, MdPhotoCamera, MdRestaurant, MdSearch, MdTune, MdVisibility, MdVisibilityOff } from 'react-icons/md';
import { auth } from '../lib/firebase.js';
import { BUNDLED } from '../lib/foods.js';
import { MIN, strength } from '../lib/password.js';
import { Chicken } from '../Scene.jsx';
import { Field, Link, Logo, ThemeToggle, useTitle } from '../ui.jsx';

const MESSAGES = {
  'auth/email-already-in-use': 'That email already has an account. Sign in instead.',
  'auth/invalid-email': 'That email address does not look right.',
  'auth/weak-password': 'Use a password with at least 6 characters.',
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/wrong-password': 'Wrong email or password.',
  'auth/user-not-found': 'Wrong email or password.',
  'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.',
  'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site and try again.',
  'auth/operation-not-allowed': 'This way of signing in is not turned on yet. Use your email instead.',
  'auth/user-disabled': 'This account has been turned off.',
  'auth/network-request-failed': 'No connection. Check your internet and try again.',
};
const CLOSED = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'];
/** Text beside each form. */
const SIDE = {
  up: {
    title: 'Set up once, then log your first meal',
    points: [
      [MdTune, 'Pick a username and enter your height, weight and activity.'],
      [MdFlag, 'Choose to lose, maintain or gain. You get your calories, protein, carbs and fat for the day.'],
      [MdRestaurant, `Log from ${BUNDLED.length} built-in foods, 4,000 products sold in the Philippines, a barcode number or a photo of your plate.`],
    ],
  },
  in: {
    title: 'Your records are where you left them',
    points: [
      [MdSearch, 'Search a food and see how it changes the calories you have left.'],
      [MdPhotoCamera, 'Scan a plate and check each weight before you log it.'],
      [MdMonitorWeight, 'Log your water and weight. Insights shows your weight over time.'],
    ],
  },
  reset: {
    title: 'Get back into your account',
    points: [
      [MdMailOutline, 'We email you a link to choose a new password. If it does not arrive, look in your spam folder.'],
      [MdRestaurant, 'Your meals, weights and saved foods stay as they are.'],
    ],
  },
};
const TITLE = { up: 'Create an account', in: 'Sign in', reset: 'Reset your password' };

export default function Auth({ start }) {
  const [mode, setMode] = useState(start); // up | in | reset
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  useTitle(TITLE[mode]);
  const switchTo = (m) => (setMode(m), setError(''), setNote(''));

  async function run(work) {
    setBusy(true);
    setError('');
    setNote('');
    try {
      await work();
    } catch (err) {
      if (!CLOSED.includes(err.code)) setError(MESSAGES[err.code] ?? 'Something went wrong. Please try again.');
    }
    setBusy(false);
  }
  // A new Google account has no profile yet, so the setup page asks for a username next.
  const google = () => run(() => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    return signInWithPopup(auth, provider);
  });
  const submit = (e) => {
    e.preventDefault();
    run(async () => {
      if (mode === 'up') await createUserWithEmailAndPassword(auth, email.trim(), password);
      else if (mode === 'in') await signInWithEmailAndPassword(auth, email.trim(), password);
      else {
        // Say the same for an unknown email, so nobody can find out who has an account.
        await sendPasswordResetEmail(auth, email.trim()).catch((e) => { if (e.code !== 'auth/user-not-found') throw e; });
        setNote('If that email has an account, a reset link is on its way.');
      }
    });
  };

  return (
    <main className="auth">
      <header className="land-top"><Link to="/"><Logo /></Link><ThemeToggle /></header>
      <aside className="auth-side">
        <Chicken value={1} />
        <h2>{SIDE[mode].title}</h2>
        <ul>{SIDE[mode].points.map(([Icon, text]) => <li key={text}><Icon />{text}</li>)}</ul>
      </aside>
      <form className="card stack" onSubmit={submit}>
        <h1>{TITLE[mode]}</h1>
        {mode !== 'reset' && <>
          <button type="button" className="btn ghost google" disabled={busy} onClick={google}><FcGoogle />Continue with Google</button>
          <p className="or">or use your email</p>
        </>}
        <Field label="Email" type="email" autoComplete="email" autoFocus required value={email} onChange={(e) => setEmail(e.target.value)} />
        {mode !== 'reset' && (
          <Password
            key={mode} minLength={mode === 'up' ? MIN : undefined}
            autoComplete={mode === 'up' ? 'new-password' : 'current-password'}
            value={password} onChange={(e) => setPassword(e.target.value)}
          >{mode === 'up' && <Strength password={password} email={email} />}</Password>
        )}
        {error && <p className="warm" role="alert">{error}</p>}
        {note && <p role="status">{note}</p>}
        <button className="btn" disabled={busy}>{busy ? 'One moment' : { up: 'Create account', in: 'Sign in', reset: 'Send reset link' }[mode]}</button>
        <p className="links">
          {mode !== 'in' && <button type="button" className="plain" onClick={() => switchTo('in')}>I already have an account</button>}
          {mode !== 'up' && <button type="button" className="plain" onClick={() => switchTo('up')}>Create an account</button>}
          {mode === 'in' && <button type="button" className="plain" onClick={() => switchTo('reset')}>Forgot password</button>}
        </p>
      </form>
    </main>
  );
}

function Password({ children, ...p }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="field">
      <label htmlFor="password">Password</label>
      <div>
        <input {...p} id="password" type={shown ? 'text' : 'password'} required autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-describedby={children ? 'strength' : undefined} />
        <button type="button" className="icon" aria-label={shown ? 'Hide password' : 'Show password'} title={shown ? 'Hide password' : 'Show password'} onClick={() => setShown(!shown)}>{shown ? <MdVisibilityOff /> : <MdVisibility />}</button>
      </div>
      {children}
    </div>
  );
}

function Strength({ password, email }) {
  const s = strength(password, email);
  return (
    <div className="strength" data-level={password ? s.level : undefined}>
      <div aria-hidden="true"><i /><i /><i /></div>
      <small id="strength" role="status">{password ? <><b>{s.label}.</b> {s.tip}</> : `At least ${MIN} characters`}</small>
    </div>
  );
}
