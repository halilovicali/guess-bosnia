import { memo, useMemo } from 'react';
import { createProjection, getHomeView, getViewBox, ZOOM_LEVELS } from '../lib/map.js';
import { getCantonName } from '../lib/locales.js';

const MapContext = memo(function MapContext({ nation, boundaries, projection, neighbors }) {
  if (!projection) return null;
  return (
    <g id="map-context">
      <path d={projection.path(nation)} className="nation" fillRule="evenodd" />
      {boundaries.map(feature => (
        <path key={feature.id} d={projection.path(feature.geometry)} className="boundary" />
      ))}
      {projection.neighbors.map(({ name, coordinates: [x, y] }) => (
        <text key={name} className="neighbor" x={x} y={y}>{neighbors[name] ?? name}</text>
      ))}
    </g>
  );
});

export default memo(function RoundMap({
  nation, boundaries, canton, clue, correct, ready, zoom, onZoom, onPlay, playButton, t,
}) {
  const projection = useMemo(() => nation ? createProjection(nation) : null, [nation]);
  const region = useMemo(() => canton && {
    path: projection.path(canton.geometry),
    bounds: projection.bounds(canton.geometry),
  }, [canton, projection]);
  const active = useMemo(() => clue && {
    path: projection.path(clue.geometry),
    bounds: projection.bounds(clue.geometry),
    river: clue.properties.kind === 'river',
  }, [clue, projection]);
  const home = getHomeView(region?.bounds);
  const smallClue = active && Math.max(active.bounds.width, active.bounds.height) < 10;
  const level = zoom ?? (smallClue ? Math.max(2, home.level) : home.level);
  const center = level <= home.level ? home.center : active?.bounds.center ?? home.center;
  const regionName = canton ? getCantonName(canton, t) : t.country;

  return (
    <div className="map-frame">
      <svg id="map" role="img"
        aria-label={t.mapLabel(regionName, clue?.properties.kind)}
        viewBox={getViewBox(level, center)}>
        <defs>
          <linearGradient id="land" x2="78%" y2="100%">
            <stop stopColor="#d5f69b" />
            <stop offset="1" stopColor="#aee487" />
          </linearGradient>
        </defs>
        <MapContext nation={nation} boundaries={boundaries} projection={projection} neighbors={t.neighbors} />
        <g id="map-region">
          {region && <path d={region.path} className="canton-boundary" />}
        </g>
        <g id="map-active" className={correct ? 'is-correct' : undefined}>
          {active?.river && <path d={active.path} className="river-halo" />}
          {active && <path d={active.path} className={active.river ? 'clue-river' : 'clue-place'} fillRule="evenodd" />}
        </g>
      </svg>
      <div className="zoom" role="group" aria-label={t.zoom} inert={!active}>
        <button type="button" aria-label={t.zoomIn} disabled={!active || level === ZOOM_LEVELS.length - 1}
          onClick={() => onZoom(level + 1)}>+</button>
        <button type="button" aria-label={t.zoomOut} disabled={!active || level === 0}
          onClick={() => onZoom(level - 1)}>−</button>
        <button type="button" aria-label={t.resetZoom} disabled={!active || level === home.level}
          onClick={() => onZoom(home.level)}>⌂</button>
      </div>
      {ready && (
        <div className="start-overlay" id="start-overlay">
          <button type="button" id="play" className="play-button" ref={playButton} onClick={onPlay}>{t.play}</button>
        </div>
      )}
    </div>
  );
});
