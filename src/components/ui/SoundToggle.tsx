import { toggleSound, useSoundEnabled } from '@/audio/soundscape';

interface SoundToggleProps {
  readonly className?: string;
}

/**
 * Minimalist 4-bar equalizer sound toggle (opt-in, zero external audio files).
 */
export function SoundToggle({ className = '' }: SoundToggleProps) {
  const on = useSoundEnabled();

  return (
    <button
      type="button"
      onClick={() => toggleSound()}
      className={`sound-toggle ${on ? 'is-on' : ''} ${className}`.trim()}
      aria-pressed={on}
      aria-label={on ? 'Desativar som ambiente do laboratório' : 'Ativar som ambiente do laboratório'}
      title={on ? 'Som ativado' : 'Ativar som sutil'}
    >
      <span className="sound-toggle-bars" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </span>
      <span className="sound-toggle-label">{on ? 'SOM' : 'MUDO'}</span>
    </button>
  );
}
