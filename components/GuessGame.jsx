'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Dropdown from './Dropdown.jsx';
import RoundMap from './RoundMap.jsx';
import { ClueType, LetterHint, RoundClock } from './RoundClues.jsx';
import { loadCatalog } from '../lib/catalog.js';
import {
  checkGuess, createGame, finishRound, prepareRound, ROUND_DURATION_MS, scoreGuess, secondsRemaining,
} from '../lib/game.js';
import { unlockAudio } from '../lib/sounds.js';
import { formatFeedback, getCantonName } from '../lib/locales.js';

const ROUND_OPTIONS = [3, 5, 10, 15];
const MODES = ['mixed', 'city', 'river'];

function RoundPicker({ value, onChange, t }) {
  return (
    <fieldset className="round-picker" id="round-picker">
      <legend className="sr-only">{t.rounds}</legend>
      <span className="round-picker-title" aria-hidden="true">{t.rounds}</span>
      <div className="round-options">
        {ROUND_OPTIONS.map(count => (
          <label key={count}>
            <input type="radio" name="round-count" value={count} checked={count === value}
              onChange={() => onChange(count)} />
            <span>{count}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function GuessPanel({ game, guess, onChange, onGuess, onAdvance, input, advanceButton, t }) {
  const log = useRef(null);
  const entries = game?.log;
  const canGuess = !!game && !game.result;
  let advanceLabel = t.reveal;
  if (game?.result === 'finished') advanceLabel = t.playAgain;
  else if (game?.result) advanceLabel = game.index + 1 === game.deck.length ? t.results : t.nextRound;

  useLayoutEffect(() => {
    log.current.scrollTop = log.current.scrollHeight;
  }, [entries]);

  return (
    <section className="play-card" aria-labelledby="guess-title" inert={!game}>
      <div className="play-header">
        <h2 id="guess-title">{t.guesses}</h2>
        <span className="score" role="status">
          <img src="/assets/icons/star.svg" alt="" width="18" height="18" />
          <span id="score">{game?.points ?? 0}</span><span className="sr-only"> {' '}{t.points}</span>
        </span>
      </div>
      <div id="log-wrap" className="log-wrap" ref={log}>
        {!entries?.length && (
          <div id="log-empty">
            <span className="bubble-icon" aria-hidden="true"><i /></span>
            <p>{t.guessInstructions}</p>
          </div>
        )}
        <ul id="log" role="log" aria-label={t.guessHistory}>
          {entries?.map((entry, index) => (
            <li key={index} data-result={entry.result === 'timeout' ? 'revealed' : entry.result}>
              {formatFeedback(entry, t, true)}
            </li>
          ))}
        </ul>
      </div>
      <div className="play-controls">
        <p id="feedback" role="status">{formatFeedback(game?.feedback, t)}</p>
        <form id="guess-form" onSubmit={onGuess}>
          <label className="sr-only" htmlFor="guess">{t.yourGuess}</label>
          <input id="guess" placeholder={t.guessPlaceholder} autoComplete="off" maxLength={100}
            disabled={!canGuess} value={guess} onChange={event => onChange(event.target.value)} ref={input} />
          <button className="primary" id="submit" type="submit" disabled={!canGuess}>{t.guess}</button>
        </form>
        <button className="secondary" id="advance" type="button" disabled={!game}
          onClick={onAdvance} ref={advanceButton}>{advanceLabel}</button>
      </div>
    </section>
  );
}

export default function GuessGame({ t }) {
  const [maps, setMaps] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [mode, setMode] = useState('mixed');
  const [cantonId, setCantonId] = useState('');
  const [roundCount, setRoundCount] = useState(10);
  const [game, setGame] = useState(null);
  const [seconds, setSeconds] = useState(ROUND_DURATION_MS / 1000);
  const [guess, setGuess] = useState('');
  const [zoom, setZoom] = useState(null);
  const board = useRef(null);
  const mapCard = useRef(null);
  const playButton = useRef(null);
  const input = useRef(null);
  const advanceButton = useRef(null);
  const focusNext = useRef(null);
  const mapResize = useRef(null);
  const previousWidth = useRef(null);

  const canton = maps?.cantons.get(cantonId);
  const cantonOptions = [
    { value: '', label: t.wholeCountry },
    ...Array.from(maps?.cantons.values() ?? [], ({ feature }) => ({
      value: feature.id, label: getCantonName(feature, t),
    })),
  ];
  const catalog = canton?.catalog ?? maps?.catalog;
  const available = catalog ? (mode === 'mixed' ? catalog.city.length + catalog.river.length : catalog[mode].length) : 0;
  const ready = !!maps && !game;
  const playing = !!game;
  const activeRound = game && !game.result ? game.round : null;
  const finished = game?.result === 'finished';
  const clue = game?.deck[game.index];
  const river = clue?.properties.kind === 'river';

  useEffect(() => {
    const controller = new AbortController();
    loadCatalog(controller.signal).then(data => {
      if (!controller.signal.aborted) setMaps(data);
    }).catch(error => {
      if (controller.signal.aborted) return;
      console.error(error);
      setLoadError(true);
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    document.addEventListener('pointerdown', unlockAudio);
    document.addEventListener('keydown', unlockAudio);
    return () => {
      document.removeEventListener('pointerdown', unlockAudio);
      document.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  useEffect(() => {
    if (!activeRound) return;
    const interval = window.setInterval(() => {
      const remaining = secondsRemaining(activeRound.deadline, performance.now());
      setSeconds(remaining);
      if (remaining !== 0) return;
      window.clearInterval(interval);
      setGame(current => current?.round === activeRound && !current.result
        ? finishRound(current, 'timeout') : current);
    }, 200);
    return () => window.clearInterval(interval);
  }, [activeRound]);

  useLayoutEffect(() => {
    const width = previousWidth.current;
    previousWidth.current = null;
    if (!width) return;
    const scale = width / mapCard.current.offsetWidth;
    if (Math.abs(scale - 1) < 0.01 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const style = getComputedStyle(board.current);
    const animation = mapCard.current.animate(
      [{ transform: `scaleX(${scale})` }, { transform: 'scaleX(1)' }],
      {
        duration: Number.parseFloat(style.getPropertyValue('--panel-duration')),
        easing: style.getPropertyValue('--panel-easing').trim(),
      },
    );
    mapResize.current = animation;
    return () => animation.cancel();
  }, [playing]);

  useLayoutEffect(() => {
    const target = focusNext.current;
    focusNext.current = null;
    if (target) target.current?.focus({ preventScroll: true });
    else if (game?.result === 'timeout' && document.activeElement === document.body) {
      advanceButton.current.focus({ preventScroll: true });
    }
  }, [game]);

  function captureWidth() {
    previousWidth.current = mapCard.current.getBoundingClientRect().width;
    mapResize.current?.cancel();
  }

  function resetGame() {
    if (game) captureWidth();
    setGame(null);
    setGuess('');
    setZoom(null);
  }

  function beginRound(next) {
    setSeconds(ROUND_DURATION_MS / 1000);
    setGuess('');
    setZoom(null);
    setGame({
      ...next,
      result: null,
      feedback: null,
      round: prepareRound(next.deck[next.index], performance.now()),
    });
  }

  function startGame(event) {
    if (!available) return;
    captureWidth();
    if (event.detail === 0 || matchMedia('(pointer: fine)').matches) focusNext.current = input;
    beginRound({ ...createGame(catalog, mode, roundCount), log: [] });
  }

  function settle(result, now, points) {
    if (result !== 'timeout') focusNext.current = advanceButton;
    setSeconds(secondsRemaining(game.round.deadline, now));
    setGame(finishRound(game, result, points));
  }

  function submitGuess(event) {
    event.preventDefault();
    const value = guess.trim();
    if (!value || !activeRound) return;
    const now = performance.now();
    const points = scoreGuess(activeRound.deadline - now);
    if (points === 0) {
      settle('timeout', now);
      return;
    }
    setGuess('');
    if (checkGuess(clue, value)) {
      settle('correct', now, points);
    } else {
      focusNext.current = input;
      const feedback = { result: 'incorrect', value };
      setGame({ ...game, feedback, log: [...game.log, feedback] });
    }
  }

  function advance() {
    if (finished) {
      focusNext.current = playButton;
      resetGame();
    } else if (activeRound) {
      const now = performance.now();
      settle(now >= activeRound.deadline ? 'timeout' : 'revealed', now);
    } else if (game.index + 1 < game.deck.length) {
      focusNext.current = input;
      beginRound({ ...game, index: game.index + 1 });
    } else {
      setGame({ ...game, lastResult: game.result, result: 'finished', feedback: { result: 'finished' } });
    }
  }

  let roundLabel = loadError ? t.mapUnavailable : t.loadingMap;
  let prompt = loadError ? t.mapLoadError : t.preparingMap;
  if (ready) {
    roundLabel = available < roundCount ? t.availableClues(available) : '';
    prompt = t.ready;
  } else if (finished) {
    roundLabel = t.complete;
    prompt = t.correctCount(game.score, game.deck.length);
  } else if (game) {
    roundLabel = t.roundOf(game.index + 1, game.deck.length);
    prompt = river ? t.guessRiver : t.guessPlace;
  }

  return (
    <main className="shell">
      <div className="intro">
        <div className="intro-title">
          <p className="eyebrow country">{t.country}</p>
          <h1>{t.hero} <span>{t.heroAccent}</span></h1>
        </div>
        <div className="game-options">
          <Dropdown label={t.canton} options={cantonOptions} value={cantonId}
            disabled={!maps} onChange={value => { setCantonId(value); resetGame(); }} />
          <fieldset className="mode-picker" disabled={!maps}>
            <legend>{t.questionType}</legend>
            {MODES.map(value => (
              <label key={value}>
                <input type="radio" name="mode" value={value} checked={mode === value}
                  onChange={() => { setMode(value); resetGame(); }} />
                <span>{t.modes[value]}</span>
              </label>
            ))}
          </fieldset>
        </div>
      </div>
      <div className={playing ? 'game is-playing' : 'game'} ref={board}>
        <section className="map-card" aria-labelledby="prompt" ref={mapCard}>
          <div className="map-header">
            <div>
              <div className="round-meta">
                {playing && !finished && (
                  <RoundClock deadline={game.round.deadline} seconds={seconds} counting={!!activeRound} t={t} />
                )}
                {roundLabel && <p className="eyebrow" id="round">{roundLabel}</p>}
              </div>
              <h2 id="prompt">{prompt}</h2>
              {playing && !finished && <LetterHint round={game.round} seconds={seconds} solved={!activeRound} />}
            </div>
            {ready && <RoundPicker value={roundCount} onChange={setRoundCount} t={t} />}
            {playing && !finished && <ClueType mode={mode} river={river} t={t} />}
          </div>
          <RoundMap nation={maps?.nation.geometry} boundaries={maps?.boundaries}
            canton={canton?.feature} clue={clue} correct={game?.result === 'correct' || (finished && game.lastResult === 'correct')}
            ready={ready && available > 0} zoom={zoom} onZoom={setZoom}
            onPlay={ready ? startGame : undefined} playButton={playButton} t={t} />
        </section>
        <GuessPanel game={game} guess={guess} onChange={setGuess} onGuess={submitGuess} onAdvance={advance}
          input={input} advanceButton={advanceButton} t={t} />
      </div>
    </main>
  );
}
