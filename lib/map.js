const WIDTH = 800;
const HEIGHT = 510;
export const ZOOM_LEVELS = [1, 1.65, 2.7, 4.4];
const NEIGHBORS = [
  ['CROATIA', [15.47, 44.93]],
  ['SERBIA', [19.75, 44.27]],
  ['MONTENEGRO', [19.5, 43.19]],
  ['ADRIATIC SEA', [16.55, 43.15]],
];

function mercator([longitude, latitude]) {
  return [longitude, -Math.log(Math.tan(Math.PI / 4 + latitude * Math.PI / 360)) * 180 / Math.PI];
}

function lines({ type, coordinates }) {
  switch (type) {
    case 'LineString': return [coordinates];
    case 'MultiLineString':
    case 'Polygon': return coordinates;
    case 'MultiPolygon': return coordinates.flat();
    default: throw new Error(`Unsupported map geometry: ${type}`);
  }
}

function bounds(points) {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    box[0] = Math.min(box[0], x);
    box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x);
    box[3] = Math.max(box[3], y);
  }
  return box;
}

export function createProjection(nation) {
  const [left, top, right, bottom] = bounds(lines(nation).flat().map(mercator));
  const scale = Math.min((WIDTH - 130) / (right - left), (HEIGHT - 54) / (bottom - top));

  function project(coordinates) {
    const [x, y] = mercator(coordinates);
    return [
      WIDTH / 2 + (x - (left + right) / 2) * scale,
      HEIGHT / 2 + (y - (top + bottom) / 2) * scale,
    ];
  }

  return {
    neighbors: NEIGHBORS.map(([name, coordinates]) => ({ name, coordinates: project(coordinates) })),
    bounds(geometry) {
      const [left, top, right, bottom] = bounds(lines(geometry).flat().map(project));
      return { width: right - left, height: bottom - top, center: [(left + right) / 2, (top + bottom) / 2] };
    },
    path(geometry) {
      const close = geometry.type.endsWith('Polygon') ? 'Z' : '';
      return lines(geometry).map(line => `M${line.map(coordinates =>
        project(coordinates).map(value => value.toFixed(2)).join(',')).join('L')}${close}`).join('');
    },
  };
}

export function getHomeView(cantonBounds) {
  if (!cantonBounds) return { level: 0, center: [WIDTH / 2, HEIGHT / 2] };
  const maxZoom = Math.min(WIDTH / cantonBounds.width, HEIGHT / cantonBounds.height) * 0.78;
  const level = Math.max(0, ZOOM_LEVELS.slice(0, -1).findLastIndex(factor => factor <= maxZoom));
  return { level, center: cantonBounds.center };
}

export function getViewBox(level, center) {
  const width = WIDTH / ZOOM_LEVELS[level];
  const height = HEIGHT / ZOOM_LEVELS[level];
  const x = Math.max(0, Math.min(WIDTH - width, center[0] - width / 2));
  const y = Math.max(0, Math.min(HEIGHT - height, center[1] - height / 2));
  return [x, y, width, height].join(' ');
}
