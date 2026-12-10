import { VolumeX } from 'lucide-react';
import { toggleSound, useSoundEnabled } from '@/audio/soundscape';

interface SoundToggleProps {
  readonly className?: string;
}

/**
 * Opt-in sound toggle (zero external audio files). Off, it is a crossed-out speaker: four flat bars
 * alone read as "loading" or a menu. On, the bars come alive as an equalizer.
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
      {on ? (
        <span className="sound-toggle-bars" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </span>
      ) : (
        <VolumeX className="sound-toggle-icon" size={15} strokeWidth={1.8} aria-hidden="true" />
      )}
      <span className="sound-toggle-label">{on ? 'SOM' : 'MUDO'}</span>
    </button>
  );
}
