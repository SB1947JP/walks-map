# Routes Walked / Mountains Hiked

A map of my walks and hikes, built from GPX files. Hosted on GitHub Pages and embedded on [seanbreslin.jp](https://seanbreslin.jp).

## Adding a walk

1. Upload the GPX file into the `gpx/` folder (on GitHub: open `gpx/`, then **Add file → Upload files**).
2. Optional: add a line for it to `walks.json` with the name, type and blog link.
3. Commit. The map updates by itself in about a minute.

## walks.json

Everything is optional. Anything you leave out is taken from the GPX file. Walks are green, hikes are red. If no type is given, it counts as a walk.

```json
{
  "horikawa-walk.gpx": {
    "title": "Horikawa Walk",
    "type": "walk",
    "date": "2025-12-29",
    "description": "Walking the Horikawa from Nagoya Port to the Shōnai River.",
    "url": "https://seanbreslin.jp/2025/12/29/walking-the-horikawa-through-nagoya-ocean-to-source/"
  },
  "mt-ontake.gpx": {
    "type": "hike",
    "url": "https://seanbreslin.net/2019/10/06/mt-ontake-hike-new-goals/"
  }
}
```

Clicking a route shows the blog post's featured image, fetched from WordPress automatically. To use a different picture, add `"image": "https://…"`.

Each entry needs a comma after its closing `}` except the last one.

Walks alternate between a light and a dark green so neighbouring sections stand apart. The map picks the shade automatically. To set it yourself, add `"shade": "light"` or `"shade": "dark"`, or `"colour": "#b63681"` for any colour you like.

## Edo highways layer

Under **Map style**, "Edo highways (江戸街道)" shows Edo-period roads and post towns, adapted from
chizutodesign's [Edo-Era Journey Planner](https://maps.chizutodesign.com/edo-routing/) (CC BY-SA 4.0),
which is built on ROIS-DS CODH datasets (CC BY 4.0). The data is in `edo/`; see `edo/LICENSE.md`.
The credit appears in the map's corner whenever the layer is on.

## Embedding on WordPress

Add a **Custom HTML** block:

```html
<iframe src="https://YOUR-GITHUB-USERNAME.github.io/walks-map/" width="100%" height="600" style="border:0" loading="lazy" title="Routes walked and mountains hiked"></iframe>
```

## First-time setup

In the repo, go to **Settings → Pages** and set **Source** to **GitHub Actions**.
