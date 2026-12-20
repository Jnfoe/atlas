/* OpenFreeMap polygon water projected into the same 900 × 600 frame as the DEM.
   The caller clips buffered coordinates to the returned tile rectangles. */
(() => {
  "use strict";
  const catalog = "https://tiles.openfreemap.org/planet";
  const cache = new Map();
  const decoder = new TextDecoder();
  let template;

  function check(ok) {
    if (!ok) throw new Error("Invalid water tile");
  }

  // Read only the protobuf wire types present in Mapbox vector tiles.
  class Reader {
    constructor(bytes) {
      this.bytes = bytes;
      this.pos = 0;
    }
    uint(skip = false) {
      let value = 0;
      for (let i = 0; i < 10; i++) {
        const b = this.bytes[this.pos++];
        check(b !== undefined && (i < 9 || b < 2));
        if (!skip) value += (b & 127) * 2 ** (7 * i);
        if (b < 128) {
          check(value <= 0xffffffff);
          return value;
        }
      }
      throw new Error("Invalid varint");
    }
    delta() {
      const n = this.uint();
      return (n >>> 1) ^ -(n & 1);
    }
    fields(visit) {
      while (this.pos < this.bytes.length) {
        const key = this.uint(), field = key >>> 3, wire = key & 7;
        check(field);
        if (!wire) {
          // Skip 64-bit feature identifiers without rounding them to JS numbers.
          if (field === 1) this.uint(true);
          else visit(field, this.uint());
        } else {
          check(wire === 1 || wire === 2 || wire === 5);
          const size = wire === 2 ? this.uint() : wire === 1 ? 8 : 4;
          const start = this.pos;
          this.pos += size;
          check(this.pos <= this.bytes.length);
          if (wire === 2) visit(field, this.bytes.subarray(start, this.pos));
        }
      }
    }
  }

  function decode(bytes) {
    check(bytes.length <= 8 * 1024 * 1024);
    const rings = [];
    let points = 0;
    new Reader(bytes).fields((tag, layer) => {
      if (tag !== 3) return;
      let name, extent = 4096;
      const features = [];
      new Reader(layer).fields((id, value) => {
        if (id === 1) name = decoder.decode(value);
        if (id === 2) features.push(value);
        if (id === 5) extent = value;
      });
      if (name !== "water") return;
      check(Number.isInteger(extent) && extent > 0);
      for (const feature of features) {
        let type, geometry;
        new Reader(feature).fields((id, value) => {
          if (id === 3) type = value;
          if (id === 4) geometry = value;
        });
        if (type !== 3) continue;
        check(geometry?.length);
        const reader = new Reader(geometry);
        let x = 0, y = 0;
        while (reader.pos < geometry.length) {
          // MoveTo, LineTo, ClosePath. The cursor persists across holes.
          check(reader.uint() === 9);
          x += reader.delta();
          y += reader.delta();
          const ring = [x / extent, y / extent];
          const command = reader.uint(), count = command >>> 3;
          points += count + 1;
          check((command & 7) === 2 && count >= 2 && points <= 250000);
          for (let i = 0; i < count; i++) {
            x += reader.delta();
            y += reader.delta();
            ring.push(x / extent, y / extent);
          }
          check(reader.uint() === 15);
          rings.push(ring);
        }
      }
    });
    return rings;
  }

  async function request(url) {
    const response = await fetch(url, {
      credentials: "omit", redirect: "error", signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error("Water unavailable");
    return response;
  }

  async function discover() {
    const data = await (await request(catalog)).json();
    const url = data.tiles?.[0];
    check(typeof url === "string" &&
      /^https:\/\/tiles\.openfreemap\.org\/planet\/[\w-]+\/\{z\}\/\{x\}\/\{y\}\.pbf$/.test(url));
    return url;
  }

  async function tile(url, x, y, width) {
    let rings = cache.get(url);
    if (!rings) {
      const bytes = new Uint8Array(await (await request(url)).arrayBuffer());
      rings = decode(bytes);
      if (cache.size >= 16) cache.delete(cache.keys().next().value);
      cache.set(url, rings);
    }
    let d = "";
    for (const ring of rings) {
      for (let i = 0; i < ring.length; i += 2) {
        d += (i ? "L" : "M") + (x + ring[i] * width).toFixed(2) +
          " " + (y + ring[i + 1] * width).toFixed(2);
      }
      d += "Z";
    }
    return {d, x, y, width, height: width};
  }

  globalThis.waterPaths = async view => {
    const {x, y, z, n, span} = geo.frame(view);
    template ??= discover().catch(error => { template = undefined; throw error; });
    const pattern = await template;
    const left = x - span / 2, top = y - span / 3, width = 900 / span;
    const jobs = [];
    for (let j = Math.floor(top); j < y + span / 3; j++) {
      for (let i = Math.floor(left); i < x + span / 2; i++) {
        const col = ((i % n) + n) % n;
        const url = pattern.replace("{z}", z).replace("{x}", col).replace("{y}", j);
        jobs.push(tile(url, (i - left) * width, (j - top) * width, width));
      }
    }
    return Promise.all(jobs);
  };
})();
