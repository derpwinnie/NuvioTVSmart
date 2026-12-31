<div align="center">

  <img src="assets/brand/app_logo_wordmark.png" alt="Nuvio" width="300" />

  <p>Nuvio TV for Hisense VIDAA TVs, with or without installing anything.</p>

[Open the hosted version](https://derpwinnie.github.io/NuvioTVSmart/vidaa.html) · [Downloads](https://github.com/derpwinnie/NuvioTVSmart/releases/latest) · [Nuvio](https://nuvio.tv)

</div>

> [!NOTE]
> This is an unofficial fork of [NuvioMedia/NuvioTVSmart](https://github.com/NuvioMedia/NuvioTVSmart), only for Hisense VIDAA. Nuvio itself supports VIDAA since version 1.9.0. For Samsung, LG and Vega OS use the [original](https://github.com/NuvioMedia/NuvioTVSmart).

## Two ways to use it

|                                               | Hosted tile                  | Installed app                           |
| --------------------------------------------- | ---------------------------- | --------------------------------------- |
| What is on the TV                             | a tile that opens a web page | the app and its local service           |
| Updates                                       | by themselves                | with the Installer, then restart the TV |
| Torrents, Usenet, plugins, embedded subtitles | no                           | yes                                     |
| Skip intro, sync, add-ons, direct streams     | yes                          | yes                                     |

The two do not share their data: sign in once in each. Settings, library and progress sync through your Nuvio account.

### Hosted tile

1. Download the **VIDAA tile tool** for your computer from the [tile tool releases](https://github.com/derpwinnie/NuvioTVSmart/releases?q=vidaa-tile) and double-click it.
2. Click **Set up with one click**, find your TV, enter the PIN the TV shows, and install the tile.

You can also open <https://derpwinnie.github.io/NuvioTVSmart/vidaa.html> in the TV's browser. Details: [docs/vidaa-tile.md](./docs/vidaa-tile.md).

### Installed app

1. Download `NuvioTV-VIDAA-<version>.zip` from the [latest release](https://github.com/derpwinnie/NuvioTVSmart/releases/latest).
2. Open the [Nuvio TV Installer](https://github.com/NuvioMedia/NuvioTVSmart-Installer/releases/latest), choose **VIDAA**, then **Custom Installation**, and select the ZIP.
3. Open the address it shows in the TV's browser, press **Install Nuvio TV**, and restart the TV when it is done.

More in [docs/vidaa-updates.md](./docs/vidaa-updates.md). The app tells you when a newer version of this fork is out.

**Simple Installation** in the Installer installs the official package instead. That one has Nuvio's own keys for Trakt, Simkl and other services, which this fork cannot ship. If you need those, use the official package.

## What this fork adds

- **Hosted version** that needs no installation and updates itself.
- **Silent sources are noticed.** When the TV cannot decode the audio (often DTS or TrueHD) or the video, playback stops with an explanation. With Nuvio's automatic source fallback turned on, the next source is tried.
- **Real audio track names** in the hosted version, read from the MKV file instead of "Audio 1".
- **Reliable language switching** when the TV reorders its track list.
- **Emoji and symbols** in add-on labels, on TVs whose browser has no font for them.

Which files play still depends on the TV.

## How it stays up to date

Every six hours a [workflow](./.github/workflows/vidaa.yml) looks for a new Nuvio release. It merges the release, adds the extras, runs the tests and tries the result in Chrome. Only if all of that works does it publish the hosted version and a new ZIP. Otherwise the previous version stays online.

No upstream source file is changed in this repository. The extras are in [`js/vidaa-extras/`](./js/vidaa-extras), everything about building them in [`vidaa-fork/`](./vidaa-fork).

There is no VIDAA TV in this project's setup: the checks run in a desktop browser.

## Build from source

```bash
git clone https://github.com/derpwinnie/NuvioTVSmart.git
cd NuvioTVSmart
npm ci
export NUVIO_LOCAL_PROPERTIES="$PWD/vidaa-fork/vidaa.properties"
node vidaa-fork/apply.mjs           # adds the extras to three upstream files
npm run package:vidaa:zip           # NuvioTV-VIDAA-<version>.zip
node vidaa-fork/package-pages.mjs   # hosted version in dist/vidaa/
```

`git checkout js` undoes the changes of `apply.mjs`. Tests: `node --test vidaa-fork/test/*.test.mjs`. Browser check of the hosted version: `npm ci --prefix vidaa-fork && node vidaa-fork/smoke.mjs`.

## Thanks

- The [Nuvio team](https://github.com/NuvioMedia) for the app and its VIDAA support.
- [@Empi9245](https://github.com/Empi9245) for the VIDAA work tested on a real TV that this fork grew from, the audio track fix, and [Sidee](https://github.com/Empi9245/Sidee).
- [@loggie86](https://github.com/loggie86) for testing on a real Hisense TV and working out launcher and backend details.
- [@boulete31](https://github.com/boulete31) for the VIDAA work in Nuvio itself.

Most of the fork's own code was written with AI help.

## License

[GNU General Public License v3.0](./LICENSE)
