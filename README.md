# Strata Atlas

Turn a place into a contour poster or a rotatable relief print. The same elevation samples drive both views. Built with vanilla JavaScript and SVG, without API keys or a build step.

![Mount Fuji in the contour editor](preview.png)

## Start

Extract the ZIP and open **index.html** in a current browser. Mount Fuji works offline. Other places require internet access. If your browser restricts local files, serve this directory with Python and open http://127.0.0.1:8000.

    python -m http.server 8000 --bind 127.0.0.1

1. Enter a landmark, town or address and choose a Photon result. Or enter decimal latitude and longitude, such as **37.751, 14.9934**. Coordinates bypass place search.
2. Set the radius from 1 to 100 km. This is half the approximate ground width at the center. Drag the contour map to pan or click a point to recenter. With the map focused, use the arrow keys.
3. Choose an ink palette, edit the title, change the contour count, or switch to **3D relief**. Drag horizontally or use left and right arrows on the focused relief. The vertical scale exaggerates the local height range.
4. Export editable SVG, a 3600 × 2400 PNG or use the browser print dialog for paper or PDF. For a borderless composition, turn off the caption. A small terrain credit remains.
5. **Share** creates a URL on a hosted site or a settings code for local files. Paste either into Share on another copy of Atlas. A localhost URL only opens where the app is running. The settings include coordinates and the print title.

![Mount Fuji in the relief editor](relief.png)

## Inside Atlas

- **geo.js** projects the requested center into Web Mercator, wraps at the date line and chooses a tile level based on ground width. It decodes Terrarium pixels as 256R + G + B/256 − 32768 meters and interpolates across tile edges onto a 301 × 201 grid.
- **contour.js** traces equal-height lines with marching squares and stitches adjoining segments. The caption covers the outer strips of the grid. The range describes the full sampled area.
- **relief.js** projects the grid into layered SVG ridgelines. Opaque fills hide more distant lines. Height is normalized per view, so prints from different locations use different vertical scales.
- **studio.js** manages requests, the in-memory tile cache via geo.js, print styles and downloads. An outdated response cannot replace a newer selection.

This is artwork. Elevations are sampled estimates, not surveyed heights. Tiles vary in age and resolution. Flat water or plains may produce few visible lines. Coverage is limited to centers within 84° of the equator. The bundled summit area will not necessarily contain the published summit elevation.

## Data, privacy and credits

[Mapzen Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) supply the elevation model. The bundled tile in fuji.js is [10/906/404](https://s3.amazonaws.com/elevation-tiles-prod/terrarium/10/906/404.png), accessed 2026-12-31 UTC, from USGS SRTM and GMTED2010. See [provider acknowledgments](credits.txt) and [source terms](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). Retain the applicable provider credits when distributing artwork.

Submitted text searches go to [Photon](https://photon.komoot.io/) using [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Search coverage varies. The public demo can throttle requests. Use a dedicated geocoder for larger deployments. Tile requests reveal the approximate viewed area to AWS. The app does not request device location or use analytics. Avoid entering sensitive addresses.

## Development

Run **node --test** with Node.js 22 or later. The offline suite covers decoding, alignment, wrapping, missing data, projection and occlusion. For browser checks, search Chamonix, zoom, rotate, download both formats and reopen a shared URL. To publish as a static site, serve the repository root with relative asset paths intact.
