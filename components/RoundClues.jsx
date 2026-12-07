import { useEffect, useRef } from 'react';
import { ROUND_DURATION_MS, countHints } from '../lib/game.js';
import { playClockTick, playRevealSound } from '../lib/sounds.js';

export function RoundClock({ deadline, seconds, counting, t }) {
  const hand = useRef(null);
  const sweep = useRef(null);
  const lastTick = useRef(null);
  const finalSeconds = counting && seconds > 0 && seconds <= 3;

  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const animation = hand.current.animate([{ rotate: '0turn' }, { rotate: '1turn' }], {
      duration: ROUND_DURATION_MS,
      fill: 'both',
      easing: motion.matches ? 'steps(30)' : 'linear',
    });
    animation.currentTime = Math.max(0, ROUND_DURATION_MS - (deadline - performance.now()));
    sweep.current = animation;
    return () => animation.cancel();
  }, [deadline]);

  useEffect(() => {
    if (!counting) sweep.current.pause();
  }, [counting, deadline]);

  useEffect(() => {
    if (finalSeconds && lastTick.current !== seconds) playClockTick();
    lastTick.current = finalSeconds ? seconds : null;
  }, [finalSeconds, seconds]);

  return (
    <span id="round-timer" role="timer" aria-label={t.secondsRemaining(seconds)}
      className={finalSeconds ? 'clock-ending' : undefined}>
      <span className="clock-hand" aria-hidden="true" ref={hand} />
      <span className="clock-seconds" aria-hidden="true" hidden={!finalSeconds}>
        {finalSeconds ? `${seconds}s` : ''}
      </span>
    </span>
  );
}

export function LetterHint({ round, seconds, solved }) {
  const { characters, hints } = round;
  const revealed = hints.slice(0, countHints(seconds));
  const words = [[]];
  for (const [index, character] of characters.entries()) {
    if (character === ' ') words.push([]);
    else {
      const letter = /\p{L}/u.test(character);
      words.at(-1).push({ index, letter, text: !letter || solved || revealed.includes(index) ? character : '' });
    }
  }
  const previous = useRef(null);
  const visibleCount = solved ? words.flat().filter(slot => slot.letter).length : revealed.length;
  useEffect(() => {
    if (previous.current?.round !== round || previous.current.count < visibleCount) {
      if (visibleCount) playRevealSound();
    }
    previous.current = { round, count: visibleCount };
  }, [round, visibleCount]);

  const spoken = solved ? characters.join('') : words.map(word =>
    word.map(slot => slot.text || '_').join(' ')).join('  ');
  return (
    <div id="letter-hint">
      <div className="letter-slots" aria-hidden="true">
        {words.map((word, index) => (
          <span key={index}>
            {word.map(slot => (
              <span key={slot.index} className={slot.letter ? 'letter-slot' : undefined}>{slot.text}</span>
            ))}
          </span>
        ))}
      </div>
      <span className="sr-only" role="status">{spoken}</span>
    </div>
  );
}

export function ClueType({ mode, river, t }) {
  return (
    <div id="clue-type" className="clue-type">
      {(mode === 'mixed' || !river) && (
        <span className="clue-icon place-icon" title={t.place}>
          <img src="/assets/icons/map-pin.svg" alt={t.place} width="24" height="24" />
        </span>
      )}
      {(mode === 'mixed' || river) && (
        <span className="clue-icon river-icon" title={t.river}>
          <img src="/assets/icons/waves.svg" alt={t.river} width="24" height="24" />
        </span>
      )}
    </div>
  );
}
