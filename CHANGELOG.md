# Changelog

All notable changes to CesiumLink are in this file.

## [0.3.6] - 2026-12-08

### Added

- `Nodes(...; align = :motion)` turns each marker so that its top points along the direction its
  entity moves, as seen from the camera: a plane drawn nose up flies nose first from any
  viewpoint. The direction is the one between the two keyframes the entity is blended between.
  `align = :screen`, the default, draws markers upright as before. `NODE_ALIGNS` lists the values.
- `Legend(...; orientation = :horizontal)` draws the colorbar left to right, with the title on one
  line above it, so several legends stack in one column of a `Group`. `:vertical` is the default.
- `declare_follow(...; label)` names the ridden thing in the camera line of the viewer
  ("Plane 3"). Without a label, the line shows the target as before (`sat[7]`).

### Changed

- The camera line and the readout of the viewer use plainer words. The camera line reads
  `Following Plane 3`, `View: <label of the current stop>`, `Scene view` or `Free camera`, without
  an icon, and counts `(n views)` only for a track of two or more stops. The buttons read
  **Scene view** (was **Rejoin**) and **Stop following** (was **Get off**). A stop with no label
  and no schedule reads `Unnamed view` (was `on arrival`). The readout reads
  `Time step: 2026-01-01 12:00:00 UTC` (was `Keyframe: 2026-01-01 12:00:00Z`).

### Fixed

- A float anchored to the screen stays above the timeline band at the bottom of the viewer, when
  it is declared and when the user drags it. The Core states the height of the band on the
  container as the CSS property `--cl-bottom-inset`.

## [0.3.5] - 2026-10-30

### Changed

- The viewer builds against `@cesium/core` `^0.1.0`, `@cesium/engine` `^26.4.0` and
  `@cesium/widgets` `^16.3.0`, from Cesium 1.146. Cesium 1.146 moves its math, geometry and time
  classes from `@cesium/engine` to the new `@cesium/core`. `ctx.Cesium` holds both packages, so a
  module reads `Cesium.Cartesian3` as before and the console shows no deprecation warning. A
  TypeScript module imports the types of those classes from `@cesium/core`. Cesium 1.150 removes
  them from `@cesium/engine`.
- The package allows SlateExtensionsBase 0.11 beside 0.9.1 and 0.10.

## [0.3.4] - 2026-09-29

### Added

- A viewer that loses its WebGL context builds itself again, on a new canvas and the same
  connection. A browser keeps 16 contexts for each page and takes the oldest one when a page makes
  one more, so a figure that leaks contexts stopped every globe on the page. The viewer now shows a
  note, builds again when it comes into view, and asks the server for the scene with a second
  `ready`. The camera, the clock and the 2D or 3D mode stay where the reader had them. Past three
  builds in a minute, a click starts the next one. The recording player asks for a reload instead.

### Changed

- The viewer builds against `@cesium/engine` `^26.3.0` and `@cesium/widgets` `^16.2.0`, from
  Cesium 1.145. The "Data attribution" link and the credit list it opens now work with the
  keyboard.

### Fixed

- `destroy` on a viewer gives its WebGL context back to the browser. Cesium kept it until garbage
  collection, so each Slate re-run left one more context counted against the limit of the page.
- A render error on a lost WebGL context no longer shows Cesium's "Rendering has stopped" panel.

## [0.3.3] - 2026-09-28

### Fixed

- A handler that throws on a frame held for it loses only that frame. The error goes to the
  console, and the frames held behind it still arrive. Those frames were lost.
- The Slate presenter window, at `?present=1`, shows a line of text in place of each viewer. Its
  viewers were second clients on the channels of the audience window, so the scenes there stuttered.
- The full-screen button reads only its own viewer. With a slide deck in full screen, it showed
  "exit", and a click took the deck out of full screen. A click now puts the viewer in full screen
  above the deck, and the next click goes back to the deck.
- A scene that declares no ellipsoid draws on WGS84 when a scene on another body was built before
  it on the same page. Cesium's default ellipsoid kept the other body, so the second globe took
  its shape.
- The timeline and the clock lay out again when their viewer comes into view. A viewer on a hidden
  slide lost the ruler labels, and its clock was drawn at the wrong size, when the deck went to full
  screen.
- With two viewers on one page, the speed pointer on the clock of each viewer shows again. Every
  clock painted with the gradients of the first one, so the pointer of every other viewer
  disappeared while the first clock was hidden: a timeless scene, or a slide that a deck hides.
- A viewer that asks for `core/replay` after dropped frames is caught up as a viewer that connects
  now is. On an appending scene with a `core/need` listener, it was sent the retained append, which
  extends a replace that can be among the dropped frames. The scene is now asked for a replacement
  window, and that window is broadcast.
- A window sent through `window_id!`, `window_message` and `send_message` sets the frames that a
  viewer catching up is rebuilt over. After such a window, that viewer was rebuilt over the frames
  of the window before it.

## [0.3.2] - 2026-09-24

### Added

- `examples/graticule.jl`, a sixth example: a bare globe with the graticule over it and no module
  registered, with a page of its own on the documentation site.

### Changed

- `declare_graticule` draws the lines on the ellipsoid: `altitude_m` now defaults to `0` rather
  than `30_000`. A lifted graticule drifts against the imagery under it as the camera moves, and
  the lift only ever served a session that turns `declare_globe_depth` on, which now asks for it.
- A graticule line is 0.75 px wide by default rather than 1 px.
- The viewer draws each graticule line whole and lets Cesium's depth plane hide the far half,
  rather than cutting the lines again on each camera move. Only the labels still take the limb
  test, because the depth plane does not hide the part of a label past the limb.

### Fixed

- A catalogue basemap rebuilt with another label, border style, depth or backing keeps its picker
  icon and group. Only an exact copy kept them before, so a restyled default set drew every entry
  with the Natural Earth icon under Imagery.
- A graticule label stands beside the crossing it names rather than on it, so no line runs
  through the numbers.
- A viewer in a frame shorter than about 520 px shows no scrollbar. The hidden basemap drop-down
  stayed in the layout and made the page taller than the frame. An open drop-down now scrolls
  inside itself when the frame is short.
- The satellite trails example draws on Blue Marble, because its CARTO basemap now asks for an
  API key. The solar elevation example draws no country borders: the heatmap hides the coastlines,
  so a border over it stops at no visible edge.

## [0.3.1] - 2026-09-14

### Fixed

- `magnification = :nearest` now also holds where a texel covers less than a pixel, so a raster of
  classes reads the same at every camera distance rather than blending once the camera pulls back.

## [0.3.0] - 2026-09-10

### Added

- `magnification`, a keyword of `Raster`, is what the viewer does where one texel covers many
  pixels: `:linear` blends between texels and `:nearest` draws each as a flat block. A field of
  classes wants `:nearest`, whose boundaries then land where the data puts them rather than
  smearing across a texel. The default is `:linear`, which is what was drawn before.
- `heatmap_payload` and `primitives_payload` each take a vector as well as their arguments, so a
  scene that assembles its rasters or families in a list hands the list over whole.
- `declare_graticule` draws meridians and parallels over the globe, at a spacing stated as one
  number or as `(lon, lat)`, labelled along two axes. `spacing = nothing` is the graticule off,
  which is a retained state rather than an absence. The viewer keeps only the runs of each line on
  the camera's own side of the Earth and hides a label the same way, so a graticule is never drawn
  through the globe and needs no scene-wide depth setting. Both names are exported.
- `declare_globe_depth` puts the globe in the depth buffer in front of what is drawn over it —
  Cesium's `depthTestAgainstTerrain`, which it leaves off — so the far half of a network is hidden
  by the Earth rather than drawn through it. The Core re-asserts the flag each frame, since Cesium's
  terrain picker and a scene morph both clear it.

### Fixed

- `heatmap_payload` and `primitives_payload` compile once, not once per argument count. Both were
  varargs, so a scene whose raster or family count follows a knob the reader moves paid a fresh
  compilation — up to a second for a hundred rasters, and several for as many families — every time
  the knob reached a count it had not been at before.

## [0.2.1] - 2026-09-03

A style for node labels, in #42. A faster page boot, in #44.

### Added

- `Label`, passed as the `label` keyword of `Nodes`, sets how a node's text looks: its alignment,
  pixel offset, font, colours and the camera distances it draws between. A plain `Vector{String}`
  stays valid and keeps today's look.

### Changed

- The first page of a new server opens sooner. The server precompiles the first request and the
  `ready` round trip, compresses the viewer files before a page asks for them, and marks each
  hashed file `immutable` so a browser keeps it.
- The country borders draw as one primitive on the main thread. They no longer wait for the
  geometry workers, which made them arrive seconds after the globe.
- A small `Areas` family is built on the main thread. A large one still goes to the workers, which
  the viewer now starts as soon as the widget exists.
- The `dist` field of a discovery file names the viewer tree the server serves. A server given its
  own `dist_dir` no longer downloads the viewer artifact to fill that field in.

## [0.2.0] - 2026-09-02

Basemap picker, place names and country borders, in #40. Pointer events on the boxes the `ui` module
draws, in #41.

### Added

- `KNOWN_EARTH_BASEMAPS` names seven ready-made `Imagery` values of Earth, each with its
  attribution and the border colour that reads on it. Both names are exported.
- `imagery` takes a list: a server declares a basemap set and the reader picks inside it with a
  button in the furniture group. `declare_furniture(; basemap = false)` hides the button.
- `Imagery` takes `backing`, `border_color`, `border_width` and `tiling = :gibs_geographic`.
- Place names and country borders draw above any basemap from files inside the viewer.
  `start_server` takes `named_places` and `country_borders`, both on by default, and
  `declare_furniture` takes `annotations`, the cell with one checkbox per layer. See ADR-0036.
- `Title`, `Legend` and `Group` take an optional `id`. A box that carries one is an addressed box,
  under the same name a window's `per_keyframe` entries address. `Toggle`, `Select` and a float
  carry one already.
- `on_ui_pointer(f, server, id; type, alt, ctrl, shift)` answers the pointer events an addressed box
  raises on `ui/pointer`, and is exported. The server derives the `ui/subscribe` list from the
  registered listeners and declares it again whenever that set changes, the way `core/subscribe`
  works.
- An addressed box raises `:click`, `:enter` and `:leave`, and the event carries `ev.type`, `ev.id`,
  `ev.mods` and `ev.screen`. Removing a box while the pointer is inside it raises the `:leave`, so
  every `:enter` has one behind it. See ADR-0035 and #41.

### Changed

- **Breaking behaviour.** An absent `imagery` on Earth declares the seven ready-made basemaps,
  ASTER Colour Relief first, so the globe opens by fetching tiles from `gibs.earthdata.nasa.gov`.
  `start_server(; imagery = KNOWN_EARTH_BASEMAPS.offline_natural_earth)` takes the network out.
- **Breaking behaviour.** A `credit` is HTML, sanitized to a link and light emphasis.
- `?imagery=`, `?tiling=`, `?maxlevel=` and `?credit=` in a page address apply only where no
  declaration states a basemap.
- A recording carries the whole declared set, keyed URLs included, in plain text.
- The content policy of a VSCode panel opens for each basemap's tile directory, not its host.
- Every known online basemap is geographic tiles that reach both poles.
- The viewer builds against `@cesium/engine` `^26.2.0`. See #38.

### Fixed

- The release artifact no longer carries the Cesium worker files that nothing loads. See #38.

## [0.1.3] - 2026-08-27

### Added

- `capture_canvas(server, path; scale, timeout)` writes one PNG of the viewer's canvas to a file. The
  `canvasCapture` furniture item copies the same picture to the clipboard on a left click, and its
  popup names a file and a scale. The furniture, the overlay and the floats are HTML above the
  canvas, so no capture holds them. `scale` multiplies the drawing buffer, and a viewer that cannot
  draw the picture answers with the reason. See ADR-0033.
- `Areas` takes `mesh_deg`, the degrees of arc between the vertices the browser lays inside a draped
  footprint, for the whole family. It rides the geometry window beside `drape`, and changing it
  re-tessellates. Reach for it where a footprint's sag would show: on a globe carrying real terrain,
  or with `depthTestAgainstTerrain` on.

### Changed

- A draped footprint is meshed at 4° per cell instead of 0.5°. The finer mesh was derived from the
  threshold that decides *whether* a footprint drapes, which is a different question, and it cost 28
  times the triangles for accuracy no screen resolves — a continent-sized family came to 8.2 M
  triangles and made panning visibly slow. Pass `mesh_deg` to get the old mesh back.
- The package allows SlateExtensionsBase 0.10 beside 0.9.1.

### Fixed

- An `Areas` region 180 degrees or wider in longitude, or 180 degrees or taller in latitude, stopped
  the whole scene with "normalized result is not a number". A ring holding two vertices in the same
  place threw the same error, and Julia now rejects that ring when the family is built.
- The hover tooltip goes away when the pointer moves off the globe onto a floating object, the
  overlay panel or a widget. It used to stand behind the float until the cursor came back.

## [0.1.2] - 2026-08-24

### Added

- The viewer reports the animation clock on two new Core topics. Listen to them with
  `on_event`. `core/clock` carries `ev.multiplier`, which is signed — the sign is the
  direction and the size is the speed — and `ev.playing`, which is the play/pause button.
  `core/keyframe` carries `ev.index`, the keyframe the clock just crossed into. Together they let a
  scene build frames before `core/need` asks for them, which the how-to page shows.
- A node `marker` and an edge `style` take four forms of name: a stock name, an
  `assets/<mount>/<file>` path, a `data:` URI, and the owner-namespaced name of something a browser
  module registered. The first token of the name says where the thing comes from. See ADR-0032.
- The `primitives` module exports `defineNodeSprite(name, factory)` and
  `defineEdgeMaterial(name, factory)`. A module of your own adds a marker glyph or a line material
  with them, instead of copying the whole vendored module. `examples/PulseEdges/` shows both halves
  of one registration.
- A marker takes an `assets/<mount>/<file>` path. The server serves the image as a file. Before, a
  marker image had to be a `data:` URI, which travelled again in every window that re-declared the
  family.
- Eight more stock marker glyphs for a `Nodes` family: `:diamond`, `:triangle_down`,
  `:triangle_right`, `:triangle_left`, `:pentagon`, `:hexagon`, `:cross` and `:x`, beside the
  `:disc`, `:square`, `:triangle` and `:star` that were there already.

### Changed

- `marker = "https://example.com/sat.png"` no longer throws when the family is built. The `/` makes
  the name an asset path, and the viewer reports it as the malformed asset path it is.
- Julia checks only the form of a `marker` or a `style` name, because it cannot know what a browser
  registered. A registered name that no module answers for writes one line to the browser console
  and draws the stock default. It does not throw.

## [0.1.1] - 2026-08-20

### Added

- `start_server` takes the keyword `listen`. It opens the HTTP port. It defaults to `true`
  everywhere but in a notebook cell.
- `CesiumLink.in_notebook()` tells you if the code runs in a notebook cell. The Slate extension
  installs the check when it loads.

### Changed

- A server started in a KaimonSlate cell opens no port. The cell sends its frames on the socket the
  notebook page already holds. Set `listen = true` to get a port in a cell.
- A server with no port prints `(not listening)`. A stopped server still prints `(stopped)`.
  `viewer_url` and `bound_port` name which of the two they refuse.

## [0.1.0] - 2026-08-19

- First release.
