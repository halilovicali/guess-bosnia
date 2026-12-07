"""Prepare the quiz's GeoJSON from local source downloads.

municipalities: geoBoundaries BIH ADM3 (2013), boundary ID BIH-ADM3-43093233.
  https://www.geoboundaries.org/api/current/gbOpen/BIH/ADM3/
stanari: Nominatim GeoJSON lookup with polygon_geojson=1 for OSM relation 14591181.
waterways_zip: Geofabrik Bosnia-Herzegovina free shapefile extract, 2026-11-30.
  https://download.geofabrik.de/europe/bosnia-herzegovina/
osm_border: Nominatim GeoJSON lookup with polygon_geojson=1 for OSM relation 2528142.
--cantons: geoBoundaries BIH ADM2 (2013), boundary ID BIH-ADM2-40542155.
  https://www.geoboundaries.org/api/current/gbOpen/BIH/ADM2/

Install shapely and pyshp to regenerate the data. Run the script with --help
for argument order. The browser uses the generated files directly.
"""

import argparse
from collections import defaultdict
from io import BytesIO
import json
from pathlib import Path
import re
import unicodedata
from zipfile import ZipFile

import shapefile
from shapely import STRtree, line_merge, set_precision, union_all
from shapely.geometry import MultiLineString, MultiPolygon, mapping, shape

PLACE_NAMES = {
    'Brcko District': ('Brčko', 'Brčko District', 'Distrikt Brčko'),
    'Centar': ('Centar Sarajevo', 'Centar'),
    'Doboj East': ('Doboj Istok', 'Doboj East'),
    'Gornji Vakuf-Uskoplje': ('Gornji Vakuf-Uskoplje', 'Gornji Vakuf', 'Uskoplje'),
    'Kupra na Uni': ('Krupa na Uni',),
    'Kupres (BiH)': ('Kupres', 'Kupres (FBiH)'),
    'Kupres': ('Kupres', 'Kupres (RS)'),
    'Novi Grad': ('Novi Grad', 'Bosanski Novi'),
    'Novi Grad Sarajevo': ('Novi Grad Sarajevo', 'Novi Grad'),
    'Republika Srpska': ('Višegrad',),
    'Stari Grad': ('Stari Grad Sarajevo', 'Stari Grad'),
    'Trnovo (BiH)': ('Trnovo', 'Trnovo (FBiH)'),
    'Trnovo (RS)': ('Trnovo', 'Trnovo (RS)'),
    'Ustiprača': ('Novo Goražde', 'Ustiprača'),
    'Banja Luka': ('Banja Luka', 'Banjaluka'),
}
CITY_MEMBERS = {
    'Sarajevo': ('Centar', 'Novi Grad Sarajevo', 'Novo Sarajevo', 'Stari Grad'),
    'Istočno Sarajevo': ('Istočna Ilidža', 'Istočni Stari Grad',
                         'Istočno Novo Sarajevo', 'Pale', 'Sokolac', 'Trnovo (RS)'),
}

CYRILLIC = dict(zip(
    'абвгдђежзијклљмнњопрстћуфхцчџш',
    ('a', 'b', 'v', 'g', 'd', 'đ', 'e', 'ž', 'z', 'i', 'j', 'k', 'l', 'lj',
     'm', 'n', 'nj', 'o', 'p', 'r', 's', 't', 'ć', 'u', 'f', 'h', 'c', 'č', 'dž', 'š'),
))
CYRILLIC = str.maketrans(CYRILLIC | {key.upper(): value.title() for key, value in CYRILLIC.items()})
RIVER_ALIASES = {
    'sava': ('Save',),
    'neretva': ('Narenta',),
}


def parts(geometry, kind):
    if geometry.is_empty:
        return
    if geometry.geom_type == kind:
        yield geometry
    elif hasattr(geometry, 'geoms'):
        for part in geometry.geoms:
            yield from parts(part, kind)


def polygonal(geometry):
    polygons = list(parts(geometry, 'Polygon'))
    return polygons[0] if len(polygons) == 1 else MultiPolygon(polygons)


def feature(identifier, kind, names, geometry, **properties):
    name, *aliases = names
    return {
        'type': 'Feature',
        'id': identifier,
        'properties': {'kind': kind, 'name': name, 'aliases': aliases, **properties},
        'geometry': mapping(set_precision(geometry, 0.00001)),
    }


def features(path):
    return json.loads(path.read_text())['features']


def make_places(municipalities, stanari):
    units = {}
    for item in features(municipalities):
        name = item['properties']['shapeName']
        if item['properties']['shapeID'] == '43093233B94913651340481':
            name = 'Novi Grad Sarajevo'
        if name in units:
            raise ValueError(f'Ambiguous municipality name: {name}')
        units[name] = item
    geometry = {name: shape(item['geometry']) for name, item in units.items()}
    country = union_all(list(geometry.values()))
    stanari_boundary = next(
        shape(item['geometry']) for item in features(stanari)
        if item['properties']['type'] == 'administrative'
        and item['geometry']['type'] in ('Polygon', 'MultiPolygon')
    )
    # Align the newer Stanari border with the historical municipality mosaic.
    geometry['Stanari'] = polygonal(stanari_boundary.intersection(geometry['Doboj']))
    geometry['Doboj'] = polygonal(geometry['Doboj'].difference(geometry['Stanari']))

    yield feature('bih', 'country', ('Bosnia and Herzegovina',), country)
    for name, boundary in sorted(geometry.items()):
        identifier = units[name]['properties']['shapeID'] if name in units else 'stanari'
        yield feature(identifier, 'city', PLACE_NAMES.get(name, (name,)), boundary)
    for city, members in CITY_MEMBERS.items():
        names = (city, 'East Sarajevo', 'Eastern Sarajevo') if city == 'Istočno Sarajevo' else (city,)
        yield feature(slug(city), 'city', names, union_all([geometry[name] for name in members]), composite=True)


def slug(name):
    ascii_name = unicodedata.normalize('NFKD', name.casefold().replace('đ', 'dj'))
    return re.sub(r'[^a-z0-9]+', '-', ascii_name.encode('ascii', 'ignore').decode()).strip('-')


def river_name(value):
    names = re.split(r'\s*[/;]\s*', value)
    names = [re.sub(r'^(river|rijeka|reka|река|ријека)\s+|\s+river$', '', name, flags=re.I)
             .strip().translate(CYRILLIC) for name in names]
    return tuple(dict.fromkeys(name for name in names if name))


def river_components(lines):
    tree = STRtree(lines)
    unseen = set(range(len(lines)))
    # Near-touching lines can be separated by a short unnamed segment or lake.
    for index in range(len(lines)):
        if index not in unseen:
            continue
        unseen.remove(index)
        component = [index]
        for member in component:
            for neighbor in tree.query(lines[member], predicate='dwithin', distance=0.003):
                if neighbor in unseen:
                    unseen.remove(neighbor)
                    component.append(neighbor)
        yield [lines[member] for member in component]


def make_rivers(waterways, border):
    source = 'gis_osm_waterways_free_1'
    named = defaultdict(list)
    aliases = defaultdict(set)
    with ZipFile(waterways) as archive:
        reader = shapefile.Reader(
            shp=BytesIO(archive.read(source + '.shp')),
            dbf=BytesIO(archive.read(source + '.dbf')),
        )
        for record in reader.iterShapeRecords():
            if record.record.fclass != 'river' or not record.record.name:
                continue
            names = river_name(record.record.name)
            if not names:
                continue
            key = names[0].casefold()
            named[key].extend(parts(shape(record.shape.__geo_interface__), 'LineString'))
            aliases[key].update(names)

    # Keep river centerlines running along the border despite source generalization.
    country = shape(features(border)[0]['geometry']).buffer(0.002)
    for key, lines in sorted(named.items()):
        variants = sorted(aliases[key], key=lambda name: (name.casefold() != key, name))
        variants.extend(RIVER_ALIASES.get(key, ()))
        # The Drina has separate mapped stretches on either side of reservoirs.
        components = [lines] if key == 'drina' else river_components(lines)
        for index, component in enumerate(components, 1):
            merged = line_merge(union_all(component)).intersection(country)
            visible = [line.simplify(0.00018) for line in parts(merged, 'LineString')]
            if not visible:
                continue
            geometry = visible[0] if len(visible) == 1 else MultiLineString(visible)
            # Discard subpixel fragments created when the border cuts a river.
            if geometry.length >= 0.002:
                yield feature(f'river:{key}:{index}', 'river', variants, geometry)


def make_cantons(cantons, places, rivers):
    # ADM2 puts Istočni Stari Grad in Sarajevo Canton. Use its city membership
    # from ADM3 instead, along with the other Istočno Sarajevo municipalities.
    east_sarajevo = {*CITY_MEMBERS['Istočno Sarajevo'], 'Istočno Sarajevo'}
    place_geometries = {
        item['id']: shape(item['geometry'])
        for item in places if item['properties']['kind'] == 'city'
        and east_sarajevo.isdisjoint((item['properties']['name'], *item['properties']['aliases']))
    }
    river_geometries = [(item, shape(item['geometry'])) for item in rivers]
    for item in sorted(features(cantons), key=lambda item: item['properties']['shapeName']):
        name = item['properties']['shapeName']
        if 'Canton' not in name:
            continue
        canton_id = slug(name)
        source_boundary = shape(item['geometry'])
        # Align the canton with the municipality outlines already used on the map.
        members = {
            key: geometry for key, geometry in place_geometries.items()
            if source_boundary.intersection(geometry).area > geometry.area / 2
        }
        boundary = union_all(list(members.values()))
        yield feature(canton_id, 'canton', (name,), boundary, placeIds=list(members))

        for river, geometry in river_geometries:
            clipped = geometry.intersection(boundary)
            segments = list(parts(clipped, 'LineString'))
            if sum(segment.length for segment in segments) < 0.002:
                continue
            course = segments[0] if len(segments) == 1 else MultiLineString(segments)
            river_id = river['id']
            properties = river['properties']
            names = (properties['name'], *properties['aliases'])
            yield feature(f'{canton_id}:{river_id}', 'river', names, course,
                          cantonId=canton_id, riverId=river_id)


def write_collection(path, items, sources):
    collection = {
        'type': 'FeatureCollection',
        'sources': sources,
        'attribution': '© OpenStreetMap contributors',
        'license': 'https://opendatacommons.org/licenses/odbl/1-0/',
        'features': list(items),
    }
    path.write_text(json.dumps(collection, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f"{path}: {len(collection['features'])} features")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('municipalities', type=Path)
    parser.add_argument('stanari', type=Path)
    parser.add_argument('waterways_zip', type=Path)
    parser.add_argument('osm_border', type=Path)
    parser.add_argument('--cantons', type=Path, help='also build canton filters from BIH ADM2 GeoJSON')
    parser.add_argument('--output', type=Path, default=Path('public/data'))
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    places = list(make_places(args.municipalities, args.stanari))
    rivers = list(make_rivers(args.waterways_zip, args.osm_border))
    write_collection(args.output / 'places.geojson', places, [
        'geoBoundaries BIH ADM3, 2013 vintage, public domain',
        'https://www.geoboundaries.org/api/current/gbOpen/BIH/ADM3/',
        'https://www.openstreetmap.org/relation/14591181',
    ])
    write_collection(args.output / 'rivers.geojson', rivers, [
        'https://download.geofabrik.de/europe/bosnia-herzegovina/bosnia-herzegovina-261130-free.shp.zip',
        'https://www.openstreetmap.org/relation/2528142',
    ])
    if args.cantons:
        write_collection(args.output / 'cantons.geojson', make_cantons(args.cantons, places, rivers), [
            'geoBoundaries BIH ADM2 and ADM3, 2013 vintage, public domain',
            'https://www.geoboundaries.org/api/current/gbOpen/BIH/ADM2/',
            'https://download.geofabrik.de/europe/bosnia-herzegovina/',
        ])


if __name__ == '__main__':
    main()
