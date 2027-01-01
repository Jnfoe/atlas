# Atlas

Turn a place into a contour poster or a rotatable relief print. The same elevation samples drive both views. Built with vanilla JavaScript and SVG, without API keys or a build step.

![Mount Fuji with mapped forest](preview.png)

## Start

Extract the ZIP and open **index.html** in a current browser. Mount Fuji works offline. Other places require internet access. If your browser restricts local files, serve this directory with Python and open http://127.0.0.1:8000.

    python -m http.server 8000 --bind 127.0.0.1

1. Enter a landmark, town or address and choose a Photon result. Or enter decimal latitude and longitude, such as **37.751, 14.9934**. Coordinates bypass place search.
2. Set the radius from 1 to 100 km. This is half the approximate ground width at the center. Drag the contour map to pan or click a point to recenter. With the map focused, use the arrow keys.
3. Choose an ink palette, edit the title, change the contour count, or switch to **3D relief**. Drag horizontally or use left and right arrows on the focused relief. The vertical scale exaggerates the local height range.
4. Export editable SVG, a 3600 × 2400 PNG or use the browser print dialog for paper or PDF. For a borderless composition, turn off the caption. A small terrain credit remains.
5. **Share** creates a URL on a hosted site or a settings code for local files. Paste either into Share on another copy of Atlas. A localhost URL only opens where the app is running. The settings include coordinates and the print title.

![Mount Fuji with mapped forest in relief](relief.png)

## Surface textures

Select **Mapped areas** under the print and check the textures to show. The list below the switches identifies classes found in the current view. A switch has no visible effect where its class is missing. Try **Fuji** to see forest offline. Zooming can change the detail supplied by the map.

| Switch | Motif | How Atlas chooses areas |
| --- | --- | --- |
| Forest | Green conifers | Wood and forest polygons |
| Fields | Gold crop rows | Farmland, meadow, crops, orchards and vineyards |
| Desert | Ochre dunes | Sand, dune or desert polygons, excluding tagged beaches |
| Tundra | Violet sprigs | Tagged tundra, plus heath, scrub and grassland when the view center is at least 60° north or south |

Desert and tundra are visual approximations. Sand also exists outside deserts, and polar vegetation does not always indicate tundra. The motifs do not identify specific tree species or crops.

Choose an **on all land** style to decorate the whole print except mapped water. If map data fails, manual fills cover the entire image. **No land texture** removes all four. Returning to mapped areas restores the individual switches. Shared settings preserve the mode and switches. SVG and PNG exports include the rendered textures.

## Reading the print

Choose **Tahoe** for a shoreline example. **Water texture** draws mapped water polygons as blue waves in the contour view and blue ripples across projected ridges in relief. Small streams or seasonal changes may be absent. Water color identifies coverage, not depth. If tiles fail, Atlas warns and draws elevation alone.

**Elevation legend** shows the local range in meters, with higher elevations at the top. Each palette uses the same ramp for the bar and the land. Five ticks span the sampled area, including areas under water. Flat terrain has a single reference. Both switches are included in links and exports.

Water comes from [OpenFreeMap](https://openfreemap.org/) via [OpenMapTiles](https://openmaptiles.org/), © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The offline Fuji shoreline and land cover are derived from tile 10/906/404 of the 20261227_080001_pt build. OpenFreeMap receives tile requests for other areas, even when the texture is hidden. The vector and elevation snapshots can differ in date and resolution.

## Inside Atlas

- **geo.js** projects the requested center into Web Mercator, wraps at the date line and chooses a tile level based on ground width. It decodes Terrarium pixels as 256R + G + B/256 − 32768 meters and interpolates across tile edges onto a 301 × 201 grid.
  Before interpolation, the display filter replaces an interior pixel with its neighborhood median when six or more of eight neighbors differ by over 600 meters in the same direction. This reduces isolated artifacts but can soften sharp peaks.
- **water.js** decodes water, landcover and landuse polygons from the same vector tiles. **surfaces.js** creates reusable SVG motifs and an indexed mask for relief. **layers.js** uses the same boundaries for SVG wave fills and a raster mask for projected ridges.
- **contour.js** traces equal-height lines with marching squares and stitches adjoining segments. The caption covers the outer strips of the grid. The range describes the full sampled area.
- **relief.js** projects the grid into layered SVG ridgelines. Opaque fills hide more distant lines. Height is normalized per view, so prints from different locations use different vertical scales.
- **studio.js** manages requests, the in-memory tile cache via geo.js, print styles and downloads. An outdated response cannot replace a newer selection.

This is artwork. Elevations are sampled estimates, not surveyed heights. Tiles vary in age and resolution. Flat water or plains may produce few visible lines. Coverage is limited to centers within 84° of the equator. The bundled summit area will not necessarily contain the published summit elevation.

## Data, privacy and credits

[Mapzen Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) supply the elevation model. The bundled tile in fuji.js is [10/906/404](https://s3.amazonaws.com/elevation-tiles-prod/terrarium/10/906/404.png), accessed 2026-12-31 UTC, from USGS SRTM and GMTED2010. See [provider acknowledgments](credits.txt) and [source terms](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). Retain the applicable provider credits when distributing artwork.

Submitted text searches go to [Photon](https://photon.komoot.io/) using [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Search coverage varies. The public demo can throttle requests. Use a dedicated geocoder for larger deployments. Tile requests reveal the approximate viewed area to AWS. The app does not request device location or use analytics. Avoid entering sensitive addresses.

## Development

Run **node --test** with Node.js 22 or later. The offline suite covers decoding, alignment, wrapping, missing data, projection and occlusion. For browser checks, search Chamonix, zoom, rotate, download both formats and reopen a shared URL. To publish as a static site, serve the repository root with relative asset paths intact.

### Map details

Select **Paris** and **3D relief** for a city example. Roads follow the elevation grid. Blue buildings use roof and base heights supplied by the map tiles, which may be estimates. Where height is missing or invalid, Atlas draws 9 meters above the base. Building footprints require close zoom and local map coverage.

Drag to rotate. The **Building height** slider scales the structures from 0.5× to 4×. **Vertical scale** controls terrain exaggeration. The elevation key refers to the ground. The projection uses depth slices and exterior walls, so occlusion and courtyards are approximate. Place labels appear in Contours only.

![Paris in 3D relief](city.png)
