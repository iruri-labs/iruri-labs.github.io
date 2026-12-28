#!/usr/bin/env python3
"""Build the Seoul illustration from OpenFreeMap / OpenStreetMap vector tiles.
Run with: uv run --with mapbox-vector-tile scripts/build-seoul-map.py
Only this offline authoring step needs network access; the site serves a local SVG.
"""
import json, math, pathlib, subprocess, concurrent.futures
import mapbox_vector_tile
from shapely.geometry import shape, box, mapping
from shapely import make_valid

ROOT = pathlib.Path(__file__).resolve().parents[1]
CACHE = ROOT / "output" / "map-tiles"
CACHE.mkdir(parents=True, exist_ok=True)
W, H, Z, SCALE = 1440, 960, 13, 350
def tile(lon, lat):
    return ((lon + 180) / 360 * 2**Z,
            (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2**Z)
cx, cy = tile(126.978, 37.546)
left, top = cx-W/2/SCALE, cy-H/2/SCALE
metadata = json.loads(subprocess.check_output(["curl","-fLsS","--max-time","25","https://tiles.openfreemap.org/planet"]))
url_template = metadata["tiles"][0]
indices = [(x,y) for x in range(math.floor(left),math.ceil(left+W/SCALE))
                 for y in range(math.floor(top),math.ceil(top+H/SCALE))]
def fetch(index):
    x,y=index
    path=CACHE/f"{Z}-{x}-{y}.pbf"
    if not path.exists():
        url=url_template.format(z=Z,x=x,y=y)
        path.write_bytes(subprocess.check_output(["curl","-fLsS","--max-time","30",url]))
    return x,y,mapbox_vector_tile.decode(path.read_bytes(),default_options={"y_coord_down":True})
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    tiles=list(pool.map(fetch,indices))

layers={k:[] for k in ["land","building","water","minor","major","bridge"]}
labels={}
def svg_path(geometry,x,y,extent):
    def coord(p):
        return f"{(x+p[0]/extent-left)*SCALE:.1f},{(y+p[1]/extent-top)*SCALE:.1f}"
    def line(points,close=False):
        return "M"+"L".join(coord(p) for p in points)+("Z" if close else "")
    typ=geometry["type"]
    if typ=="GeometryCollection": return "".join(svg_path(g,x,y,extent) for g in geometry["geometries"])
    c=geometry["coordinates"]
    if typ=="Polygon": return "".join(line(r,True) for r in c)
    if typ=="MultiPolygon": return "".join(line(r,True) for p in c for r in p)
    if typ=="LineString": return line(c)
    if typ=="MultiLineString": return "".join(line(l) for l in c)
    return ""
for x,y,data in tiles:
    for layer in ["landcover","landuse","building","water","transportation"]:
        if layer not in data: continue
        extent=data[layer]["extent"]
        for f in data[layer]["features"]:
            props=f["properties"]; cls=props.get("class")
            if layer=="transportation":
                if cls in ("path","service","track","rail","transit","ferry"): continue
                key="major" if cls in ("motorway","trunk","primary","secondary") else "minor"
                if props.get("brunnel")=="bridge": key="bridge"
            else: key={"landcover":"land","landuse":"land"}.get(layer,layer)
            bounds=box(max(0,(left-x)*extent), max(0,(top-y)*extent),
                       min(extent,(left+W/SCALE-x)*extent),min(extent,(top+H/SCALE-y)*extent))
            geom=make_valid(shape(f["geometry"])).intersection(bounds)
            if geom.is_empty: continue
            geom=geom.simplify(6,preserve_topology=True)
            d=svg_path(mapping(geom),x,y,extent)
            if d: layers[key].append(d)
    for f in data.get("place",{}).get("features",[]):
        name=f["properties"].get("name:en",f["properties"].get("name",""))
        if name and f["geometry"]["type"]=="Point":
            px,py=f["geometry"]["coordinates"]
            extent=data["place"]["extent"]
            sx=(x+px/extent-left)*SCALE; sy=(y+py/extent-top)*SCALE
            if 60<sx<W-60 and 80<sy<H-80: labels[name]=(sx,sy,f["properties"].get("class"))
svg=[f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" role="img" aria-labelledby="title desc">',
'<title id="title">Seoul, South Korea</title>',
'<desc id="desc">A map of central Seoul: the Han River, bridges, street network, and building footprints. Map data © OpenStreetMap contributors, OpenMapTiles, via OpenFreeMap.</desc>',
'<defs><radialGradient id="v"><stop offset=".35" stop-color="#070c14" stop-opacity="0"/><stop offset="1" stop-color="#070c14" stop-opacity=".7"/></radialGradient><linearGradient id="river" x2=".7" y2="1"><stop stop-color="#123b55"/><stop offset="1" stop-color="#174b64"/></linearGradient></defs>',
'<rect width="1440" height="960" fill="#09101a"/>']
styles={
"land":'fill="#101c29" stroke="none"',
"building":'fill="#213447" stroke="none" opacity=".75"',
"water":'fill="url(#river)" stroke="#255973" stroke-width="1"',
"minor":'fill="none" stroke="#34495d" stroke-width="1.1"',
"major":'fill="none" stroke="#718ba0" stroke-width="1.6"',
"bridge":'fill="none" stroke="#8ca7bd" stroke-width="2"',
}
for key,paths in layers.items():
    svg.append(f'<g {styles[key]} fill-rule="evenodd" stroke-linecap="round" stroke-linejoin="round">')
    svg.extend(f'<path d="{d}"/>' for d in paths);svg.append('</g>')
svg.append('<rect width="1440" height="960" fill="url(#v)"/>')
wanted={"Yongsan-gu":"YONGSAN","Mapo-gu":"MAPO","Gangnam-gu":"GANGNAM","Yeongdeungpo-gu":"YEONGDEUNGPO","Jung-gu":"JUNG-GU","Seongdong-gu":"SEONGDONG"}
for name,(x,y,cls) in labels.items():
    if name in wanted:
        svg.append(f'<text x="{x:.1f}" y="{y:.1f}" fill="#afbdcb" font-family="Arial,sans-serif" font-size="21" letter-spacing="3" text-anchor="middle" style="paint-order:stroke;stroke:#09101a;stroke-width:7">{wanted[name]}</text>')
# City-center label identifies Seoul itself, not an invented office address.
tx,ty=tile(126.978,37.5665);x=(tx-left)*SCALE;y=(ty-top)*SCALE
svg.extend([f'<g transform="translate({x:.1f} {y:.1f})"><circle r="35" fill="#7acbff" opacity=".08"/><circle r="19" fill="none" stroke="#72c9f7" stroke-width="1.2"/><circle r="5" fill="#cdf0ff"/><path d="M0-26v-9m0 61v9m-26-35h-9m61 0h9" stroke="#72c9f7"/><text x="48" y="10" fill="#f2f6ff" font-family="Arial,sans-serif" font-weight="600" font-size="34" letter-spacing="5" style="paint-order:stroke;stroke:#09101a;stroke-width:10">SEOUL</text></g>',
'<g fill="none" stroke="#90a9c1" stroke-width="1.5"><path d="M56 84V56h28m1272 0h28v28M56 876v28h28m1272 0h28v-28"/><path d="M1328 139v-56m-11 18 11-18 11 18"/><path d="M96 867v9h181v-9"/></g>',
'<g fill="#9dafc3" font-family="Arial,sans-serif" font-size="18" letter-spacing="2"><text x="1321" y="71">N</text><text x="96" y="852">2 KM</text></g>',
'</svg>'])
output=ROOT/"assets"/"illustrations"/"seoul.svg"
output.write_text("\n".join(svg))
print(json.dumps({"tiles":len(tiles),"paths":{k:len(v) for k,v in layers.items()},"bytes":output.stat().st_size,"labels":labels,"source":url_template}))
