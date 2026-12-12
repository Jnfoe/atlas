# Strata

A contour print studio that runs entirely in your browser. Turn a number into a fictional landscape, shape its ridges, and take home an editable vector or a 3600 × 2400 PNG.

![Strata showing Ochre Divide with the Ember palette and terrain controls](preview.png)

## Make a print

Open **index.html** in a modern browser. No build step, account, packages or map tiles required.

1. Click **New terrain** or enter a seed from 1 to 999999 and press Enter.
2. Adjust **Contours** for line density and **Ruggedness** for finer ridges. Use arrow keys for individual steps.
3. Pick an ink palette, tune **Line weight**, and toggle **Print caption** for edge-to-edge artwork.
4. Select **Export**. Choose SVG to edit the individual contour levels or PNG for a fixed image.

Undo and redo retain up to 100 states during the session. Reset restores the opening composition. Save your settings before refreshing. The seed reproduces the underlying landscape. To match a print, also match its controls. Caption fonts depend on the device.

### Try these recipes

| Seed | Contours | Ruggedness | Weight | Palette |
| ---: | ---: | ---: | ---: | --- |
| 4271 | 32 | 5 | 1.6 | Ember |
| 732744 | 22 | 3 | 2.1 | Orchid |
| 801 | 45 | 9 | 0.9 | Cobalt |

## How it works

1. **Generate terrain.** A seeded sequence sets the directions of a gradient noise field. Two more samples bend the coordinates before layers of increasingly fine detail are combined on a 301 × 201 grid.
2. **Trace elevations.** Marching squares finds where each contour crosses a grid cell. The engine stitches segments that share an edge into paths. The resulting curves describe invented terrain.
3. **Print.** The studio maps each level to an interpolated ink color. Style changes reuse cached geometry. The preview is an SVG, which also serves as the source for raster export.

## Development

Open index.html directly or serve the directory on loopback with Python.

    python -m http.server 8000 --bind 127.0.0.1

Visit http://127.0.0.1:8000 in a browser. Run the geometry tests with Node.js 22 or later.

    node --test

The renderer lives in terrain.js. Edit the palettes in studio.js to add an ink set. The first color is the paper, followed by low-to-high elevation colors. Check caption contrast when adding a light paper.

For a browser smoke test, shuffle, undo, redo, change a slider with an arrow key and export both formats. Confirm the SVG opens independently and the PNG is 3600 × 2400.
