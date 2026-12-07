async function readFeatures(name, signal) {
  const response = await fetch(`/data/${name}.geojson`, { signal });
  if (!response.ok) throw new Error(`Could not load ${name} (${response.status})`);
  return (await response.json()).features;
}

export async function loadCatalog(signal) {
  const [places, rivers, cantonFeatures] = await Promise.all([
    readFeatures('places', signal),
    readFeatures('rivers', signal),
    readFeatures('cantons', signal),
  ]);
  const nation = places.find(feature => feature.properties.kind === 'country');
  const cities = places.filter(feature => feature.properties.kind === 'city');
  if (!nation || !cities.length || !rivers.length) {
    throw new Error('The catalog needs a country outline, places, and rivers.');
  }

  const cantons = new Map();
  for (const canton of cantonFeatures) {
    if (canton.properties.kind !== 'canton') continue;
    const placeIds = new Set(canton.properties.placeIds);
    cantons.set(canton.id, {
      feature: canton,
      catalog: {
        city: cities.filter(place => placeIds.has(place.id)),
        river: cantonFeatures.filter(river => river.properties.cantonId === canton.id),
      },
    });
  }
  return {
    nation,
    boundaries: cities.filter(place => !place.properties.composite),
    catalog: { city: cities, river: rivers },
    cantons,
  };
}
