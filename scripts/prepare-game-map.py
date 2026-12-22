"""Convert the pinned kr-admin-geojson sig.geojson to SVG paths. See README for inputs."""
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

from shapely import Point, maximum_inscribed_circle, set_precision, unary_union
from shapely.affinity import affine_transform
from shapely.geometry import shape

# CTPRVN_CD (2023-07) -> 관광지 DB의 sido_code
SIDOS = {11: 1, 26: 6, 27: 4, 28: 2, 29: 5, 30: 3, 31: 7, 36: 8, 41: 31,
         43: 33, 44: 34, 45: 37, 46: 38, 47: 35, 48: 36, 50: 39, 51: 32}
RETIRED = {(33, "청원군"), (36, "마산시"), (36, "진해시"), (39, "북제주군"), (39, "남제주군")}


def read_districts(dump):
    with open(dump, encoding="utf8") as sql:
        line = next(row for row in sql if row.startswith("INSERT INTO `guguns`"))
    matches = re.findall(r"\(\d+,(\d+),(\d+),'([^']+)'\)", line)
    return {(int(s), name): int(g) for s, g, name in matches if (int(s), name) not in RETIRED}


def ring_path(ring):
    return "M" + " ".join(f"{int(x)},{int(y)}" for x, y in ring.coords[:-1]) + "Z"


def geometry(parts, tolerance):
    # Close narrow seams between constituent districts before simplifying the exterior.
    merged = unary_union(parts)
    outline = merged.buffer(.5, quad_segs=1).buffer(-.5, quad_segs=1) if len(parts) > 1 else merged
    simple = set_precision(outline.simplify(tolerance), 1)
    polygons = list(simple.geoms) if simple.geom_type == "MultiPolygon" else [simple]
    x, y, right, bottom = simple.bounds
    land = max(polygons, key=lambda p: p.area)
    point = maximum_inscribed_circle(land, tolerance=.25).coords[0]
    point = [round(value) for value in point]
    if not (land.contains(Point(point)) and merged.contains(Point(point))):
        raise ValueError(f"착지점이 육지를 벗어났습니다 {point}")
    path = "".join(ring_path(ring) for p in polygons for ring in [p.exterior, *p.interiors])
    return {"box": list(map(int, [x, y, right - x, bottom - y])), "point": point, "path": path}


def build(source, dump):
    districts = read_districts(dump)
    groups = defaultdict(lambda: defaultdict(list))
    for item in json.loads(Path(source).read_text(encoding="utf8"))["features"]:
        props = item["properties"]
        sido = SIDOS[int(props["CTPRVN_CD"])]
        # 수원시 장안구 등은 관광지 검색 단위인 수원시로 합친다.
        name = props["SIG_KOR_NM"].split()[0]
        projected = affine_transform(shape(item["geometry"]), [800, 0, 0, -1000, -99200, 39000])
        groups[sido][name].append(projected)

    actual = {(s, n) for s, group in groups.items() for n in group}
    if actual != districts.keys():
        raise ValueError(f"검색 코드와 지도 불일치 {actual ^ districts.keys()}")
    result = {}
    for sido, group in sorted(groups.items()):
        province = geometry([p for parts in group.values() for p in parts], 4)
        tolerance = max(.6, min(2.5, max(province["box"][2:]) / 700))
        province["districts"] = {districts[sido, n]: {"name": n, **geometry(parts, tolerance)}
                                 for n, parts in group.items()}
        result[sido] = province
    output = Path(__file__).resolve().parents[1] / "src/data/game-map.json"
    output.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf8")
    print(f"{len(result)} 시도, {len(districts)} 시군구 검증 완료")


if __name__ == "__main__":
    build(*sys.argv[1:])
