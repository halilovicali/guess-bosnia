'use client';

import { useEffect, useState } from 'react';
import GuessGame from './GuessGame.jsx';
import { DEFAULT_LOCALE, LANGUAGES, messages } from '../lib/locales.js';

const STORAGE_KEY = 'guess-bosnia-language';

export default function LocalizedGame() {
  const [locale, setLocale] = useState(DEFAULT_LOCALE);
  const t = messages[locale];

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (Object.hasOwn(messages, saved)) setLocale(saved);
    } catch {
      // The language can still be changed when browser storage is unavailable.
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = t.title;
  }, [locale, t]);

  function changeLanguage(language) {
    setLocale(language);
    try {
      localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // The selected language still applies for the current page.
    }
  }

  return (
    <>
      <header className="site-header">
        <div className="header-inner">
          <a className="brand" href="/">
            <span className="brand-icon" aria-hidden="true"><i /></span> Guess Bosnia
          </a>
          <div className="header-actions">
            <span className="header-label">{t.gameType}</span>
            <div className="language-picker" role="group" aria-label={t.language}>
              {LANGUAGES.map(({ locale: language, name, flag }) => (
                <button key={language} type="button" className="language-button" title={name}
                  aria-label={name} lang={language} aria-pressed={language === locale}
                  onClick={() => changeLanguage(language)}>
                  <img src={`/assets/flags/${flag}.svg`} alt="" width="24" height="18" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>
      <GuessGame t={t} />
      <footer className="attribution">
        <a href="https://www.geoboundaries.org/">geoBoundaries</a> ·{' '}
        <a href="https://www.openstreetmap.org/copyright">{t.contributors}</a>
      </footer>
    </>
  );
}
