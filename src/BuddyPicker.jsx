import Face from './Face.jsx';
import { buddies, buddyFor, colors } from './lib/buddies.js';
import './buddyPicker.css';

export default function BuddyPicker({ profile, onChange }) {
  const { who, color } = buddyFor(profile);
  return (
    <div className="buddy-picker">
      <fieldset>
        <legend>Choose your buddy</legend>
        <div className="buddy-options">
          {Object.entries(buddies).map(([id, label]) => (
            <label key={id}>
              <input type="radio" name="mascot" value={id} checked={who === id}
                onChange={() => onChange('mascot', id)} />
              <Face who={id} color={color} value={0.65} />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Accent color</legend>
        <div className="buddy-colors">
          {Object.entries(colors).map(([id, hex]) => (
            <label key={id}>
              <input type="radio" name="mascotColor" value={id} checked={color === id}
                onChange={() => onChange('mascotColor', id)} />
              <span style={{ background: hex || 'linear-gradient(135deg, #ff7829 50%, #1592ef 50%)' }} />
              {id}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
