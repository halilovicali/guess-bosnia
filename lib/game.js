const ROUND_COUNT = 10;
const CYRILLIC = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', ђ: 'đ', е: 'e', ж: 'ž',
  з: 'z', и: 'i', ј: 'j', к: 'k', л: 'l', љ: 'lj', м: 'm', н: 'n',
  њ: 'nj', о: 'o', п: 'p', р: 'r', с: 's', т: 't', ћ: 'ć', у: 'u',
  ф: 'f', х: 'h', ц: 'c', ч: 'č', џ: 'dž', ш: 'š',
};

function shuffle(items) {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swap]] = [shuffled[swap], shuffled[index]];
  }
  return shuffled;
}

export function createGame(catalog, mode, roundCount = ROUND_COUNT) {
  let deck;
  if (mode === 'mixed') {
    const places = shuffle(catalog.city);
    const rivers = shuffle(catalog.river);
    const placeCount = Math.ceil(roundCount / 2);
    const mixed = shuffle([...places.splice(0, placeCount), ...rivers.splice(0, roundCount - placeCount)]);
    deck = [...mixed, ...shuffle([...places, ...rivers])].slice(0, roundCount);
  } else {
    deck = shuffle(catalog[mode]).slice(0, roundCount);
  }
  return { deck, index: 0, score: 0, points: 0, result: null };
}

function normalize(text) {
  return text.toLowerCase().replace(/[а-яђјљњћџ]/gu, letter => CYRILLIC[letter] ?? letter)
    .normalize('NFD').replace(/\p{M}/gu, '')
    .replaceAll('đ', 'dj').replace(/[^\p{L}\p{N}]/gu, '');
}

export function checkGuess(feature, guess) {
  const { kind, name, aliases = [] } = feature.properties;
  const normalizedGuess = normalize(guess);
  const acceptableNames = [name, ...aliases].map(normalize);
  if (kind === 'river') {
    return acceptableNames.some(answer => [
      answer, answer + 'river', 'river' + answer, 'rijeka' + answer, answer + 'rijeka',
      'reka' + answer, answer + 'reka',
    ].includes(normalizedGuess));
  }
  return acceptableNames.includes(normalizedGuess);
}

export const ROUND_DURATION_MS = 30_000;

export function prepareRound(feature, startTime) {
  const characters = [...feature.properties.name.normalize('NFC')];
  const letters = characters.flatMap((character, index) => /\p{L}/u.test(character) ? [index] : []);
  return { characters, hints: shuffle(letters).slice(0, 3), deadline: startTime + ROUND_DURATION_MS };
}

export function secondsRemaining(deadline, now) {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

export function countHints(seconds) {
  return seconds > 20 ? 1 : seconds > 10 ? 2 : 3;
}

export function scoreGuess(remainingMs) {
  if (remainingMs <= 0) return 0;
  if (remainingMs >= 20_000) return 3;
  return remainingMs >= 10_000 ? 2 : 1;
}

export function finishRound(game, result, points = 0) {
  const correct = result === 'correct';
  const feedback = { result, value: game.deck[game.index].properties.name };
  return {
    ...game,
    result,
    score: game.score + Number(correct),
    points: game.points + points,
    feedback,
    log: [...game.log, feedback],
  };
}
