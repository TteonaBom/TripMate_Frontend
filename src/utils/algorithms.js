// TripMate에서 쓰는 알고리즘 모음
// - haversine        : 위경도 두 점 사이 거리(km)
// - MinHeap          : 최소 힙(우선순위 큐) → 가까운 순 정렬
// - solveRoute       : 여행 경로 순서 최적화(TSP, 출발지 고정·도착지 자유)
//                      12곳 이하 비트마스크 DP(정확), 그보다 많으면 최근접 이웃 + 2-opt(근사)
// - solveRouteFrom   : 내 위치에서 출발(내 위치를 출발지로 넣고 solveRoute → 모든 장소 순서를 최단으로)
// - mergeSort        : 병합 정렬(안정 정렬) → 게시판 정렬

const EARTH_RADIUS_KM = 6371;

// 하버사인 공식: 지구를 구로 보고 두 지점 사이의 대원 거리를 구한다.
export function haversine(a, b) {
  const rad = degree => degree * Math.PI / 180;
  const dLat = rad(b.lat - a.lat); const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

// 최소 힙: push / pop 모두 O(log n). compare(a, b) < 0 이면 a가 먼저 나온다.
export class MinHeap {
  constructor(compare = (a, b) => a - b) { this.items = []; this.compare = compare; }
  get size() { return this.items.length; }
  push(value) {
    const items = this.items; items.push(value); let child = items.length - 1;
    while (child > 0) { // 부모보다 작으면 위로 올림
      const parent = (child - 1) >> 1;
      if (this.compare(items[child], items[parent]) >= 0) break;
      [items[child], items[parent]] = [items[parent], items[child]]; child = parent;
    }
  }
  pop() {
    const items = this.items; if (!items.length) return undefined;
    const top = items[0]; const last = items.pop();
    if (items.length) {
      items[0] = last; let parent = 0;
      while (true) { // 자식 중 더 작은 쪽과 자리를 바꾸며 아래로 내림
        const left = parent * 2 + 1; const right = left + 1; let smallest = parent;
        if (left < items.length && this.compare(items[left], items[smallest]) < 0) smallest = left;
        if (right < items.length && this.compare(items[right], items[smallest]) < 0) smallest = right;
        if (smallest === parent) break;
        [items[parent], items[smallest]] = [items[smallest], items[parent]]; parent = smallest;
      }
    }
    return top;
  }
}

// 기준점에서 가까운 순으로 k개(생략하면 전부)를 뽑는다. 힙에 n개를 넣고 k번 꺼내므로 O(n log n + k log n).
export function nearestFirst(points, origin, k = points.length) {
  const heap = new MinHeap((a, b) => a.distance - b.distance);
  points.forEach((point, index) => heap.push({ index, distance: haversine(origin, point) }));
  const result = []; while (heap.size && result.length < k) result.push(heap.pop());
  return result; // [{ index, distance }]
}

// 경로 길이: order 순서대로 이동한 거리 합(출발지로 돌아오지 않음)
const pathLength = (order, dist) => order.reduce((sum, node, i) => i ? sum + dist[order[i - 1]][node] : 0, 0);

// 비트마스크 DP: dp[mask][j] = 출발지에서 시작해 mask의 장소를 모두 들르고 j에서 끝나는 최소 거리. O(n²·2ⁿ)
function routeByBitmaskDP(dist, start) {
  const n = dist.length; const full = (1 << n) - 1;
  const dp = Array.from({ length: 1 << n }, () => new Float64Array(n).fill(Infinity));
  const prev = Array.from({ length: 1 << n }, () => new Int8Array(n).fill(-1));
  dp[1 << start][start] = 0;
  for (let mask = 0; mask <= full; mask++) {
    if (!(mask & (1 << start))) continue;
    for (let last = 0; last < n; last++) {
      const cost = dp[mask][last]; if (cost === Infinity) continue;
      for (let next = 0; next < n; next++) {
        if (mask & (1 << next)) continue;
        const nextMask = mask | (1 << next); const candidate = cost + dist[last][next];
        if (candidate < dp[nextMask][next]) { dp[nextMask][next] = candidate; prev[nextMask][next] = last; }
      }
    }
  }
  let end = start; for (let j = 0; j < n; j++) if (dp[full][j] < dp[full][end]) end = j; // 도착지는 자유
  const order = []; let mask = full; let node = end;
  while (node !== -1) { order.push(node); const before = prev[mask][node]; mask ^= 1 << node; node = before; }
  return order.reverse();
}

// 최근접 이웃: 현재 위치에서 아직 안 간 곳 중 가장 가까운 곳으로 계속 이동. O(n²)
function routeByNearestNeighbor(dist, start) {
  const visited = new Array(dist.length).fill(false); const order = [start]; visited[start] = true;
  while (order.length < dist.length) {
    const last = order[order.length - 1]; let best = -1;
    for (let j = 0; j < dist.length; j++) if (!visited[j] && (best < 0 || dist[last][j] < dist[last][best])) best = j;
    visited[best] = true; order.push(best);
  }
  return order;
}

// 2-opt: 경로의 한 구간을 뒤집었을 때 더 짧아지면 뒤집는 것을 개선이 없을 때까지 반복(출발지는 고정)
function improveBy2Opt(order, dist) {
  const route = [...order]; let improved = true;
  while (improved) {
    improved = false;
    for (let i = 1; i < route.length - 1; i++) {
      for (let k = i + 1; k < route.length; k++) {
        const a = route[i - 1]; const b = route[i]; const c = route[k]; const d = route[k + 1];
        const before = dist[a][b] + (d === undefined ? 0 : dist[c][d]);
        const after = dist[a][c] + (d === undefined ? 0 : dist[b][d]);
        if (after + 1e-9 < before) { route.splice(i, k - i + 1, ...route.slice(i, k + 1).reverse()); improved = true; }
      }
    }
  }
  return route;
}

const EXACT_LIMIT = 12; // 2¹²·12² ≈ 59만 번 연산까지는 브라우저에서 즉시 계산됨

// points: [{ lat, lng }], start: 출발지 인덱스 → { order, distance, method }
// exactLimit: 정확히 계산할 최대 지점 수(내 위치를 출발지로 더할 때는 장소 12곳 + 1)
export function solveRoute(points, start = 0, exactLimit = EXACT_LIMIT) {
  if (points.length <= 2) { const order = points.map((_, i) => i); if (points.length === 2 && start === 1) order.reverse(); return { order, distance: points.length === 2 ? haversine(points[0], points[1]) : 0, method: 'trivial' }; }
  const dist = points.map(a => points.map(b => haversine(a, b))); // 거리 행렬
  const exact = points.length <= exactLimit;
  const order = exact ? routeByBitmaskDP(dist, start) : improveBy2Opt(routeByNearestNeighbor(dist, start), dist);
  return { order, distance: pathLength(order, dist), method: exact ? 'bitmask-dp' : 'nearest-neighbor+2opt' };
}

// 내 위치에서 출발: 내 위치를 0번 출발지로 넣고 장소 전체의 최단 순서를 구한다.
// 가장 가까운 장소부터 가면 되돌아오는 길이 생길 수 있어서, 첫 장소도 함께 고른다.
// origin: { lat, lng } → { order(장소 인덱스), distance(내 위치 → 첫 장소 포함), toFirst(내 위치 → 첫 장소), method }
export function solveRouteFrom(origin, points) {
  if (!points.length) return { order: [], distance: 0, toFirst: 0, method: 'trivial' };
  const route = solveRoute([origin, ...points], 0, EXACT_LIMIT + 1);
  const order = route.order.slice(1).map(i => i - 1);
  return { ...route, order, toFirst: haversine(origin, points[order[0]]) };
}

// 병합 정렬: 반으로 나눠 각각 정렬한 뒤 합친다. O(n log n), 같은 값은 원래 순서 유지(안정 정렬)
export function mergeSort(array, compare) {
  if (array.length <= 1) return [...array];
  const middle = array.length >> 1;
  const left = mergeSort(array.slice(0, middle), compare); const right = mergeSort(array.slice(middle), compare);
  const merged = []; let i = 0; let j = 0;
  while (i < left.length && j < right.length) merged.push(compare(left[i], right[j]) <= 0 ? left[i++] : right[j++]);
  return merged.concat(left.slice(i), right.slice(j));
}
