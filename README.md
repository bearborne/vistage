# Vistage

A free AI background remover that runs entirely in the browser. Photos never leave the device.

## Put it online with GitHub Pages (free)

1. Sign in at github.com and click **New repository**. Name it `vistage`, choose **Public**, then click **Create repository**.
2. On the new repository page, click **uploading an existing file**.
3. Drag in these 13 files: `index.html`, `style.css`, `app.js`, `worker.js`, `sam-worker.js`, `inpaint-worker.js`, `sw.js`, `manifest.webmanifest`, `icon.svg`, `favicon.ico`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`. (Optional: `README.md`.) Click **Commit changes**.
4. Go to **Settings → Pages**. Under "Branch", pick **main** and **/ (root)**, then click **Save**.
5. Wait about a minute, then refresh that page. Your link appears at the top:
   `https://YOUR-USERNAME.github.io/vistage/`

## Try it on your own computer

The page must be opened through a small web server (double-clicking `index.html` won't work, because the AI runs in a background worker):

```
python -m http.server 8000
```

Then open http://localhost:8000.

## What's inside

| File | What it does |
|---|---|
| `index.html` | The page layout |
| `style.css` | The look |
| `app.js` | The editor: backgrounds, brushes, moving the subject, export, batch, undo |
| `worker.js` | Runs the AI model in the background so the page doesn't freeze |
| `sam-worker.js` | Runs the "Select" AI (SlimSAM, Apache 2.0 license) for click-to-select |
| `inpaint-worker.js` | Runs the "Correct" AI (MI-GAN, MIT license) that fills in removed objects |
| `sw.js` | Makes the app work offline after the first visit |
| `icon.svg`, `favicon.ico`, `icon-*.png`, `apple-touch-icon.png` | The app icon (browser tab and home screen) |
| `manifest.webmanifest` | Lets phones install Vistage with its icon |

## License note

The background AI on computers is [BRIA RMBG-1.4](https://huggingface.co/briaai/RMBG-1.4). It is free for **non-commercial use only**: no ads, no payments, no paid client work.
On phones it is [MODNet](https://huggingface.co/Xenova/modnet) (Apache 2.0), a small model made for people photos.
