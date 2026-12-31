# NuvioTVSmart (fork)

- This fork targets only **Hisense VIDAA**; Tizen and webOS do not matter. Low priority, occasional updates.
- **Never edit upstream files.** Only `README.md`, `AGENTS.md` and `.github/` differ from upstream, everything else of the fork is new files: `js/vidaa-extras/`, `vidaa-fork/`, `tools/`, `installer/`, `scripts/build-vidaa-tile.mjs`, `docs/vidaa-tile.md`, four fonts. That keeps the automatic merge free of conflicts.
- Extras hook in by wrapping methods at runtime. `vidaa-fork/apply.mjs` adds the calls to three upstream files at build time; never commit its result (`git checkout js`).
- `.github/workflows/vidaa.yml` publishes every upstream release by itself (Pages and the ZIP). It merges inside the run and pushes nothing, so `main` may be older than what is live. Every push to `main` goes live to real users.
- When that workflow fails: run `vidaa-fork/merge-upstream.sh <tag>`, fix the extra that `vidaa-fork/test/hooks.test.mjs` names, commit the merge.
- Drop an extra once upstream does the same.
- App releases must stay "latest" with upstream's exact version as tag: installed copies look there for updates. Tile tool releases use `--latest=false`.
- Keep `vidaa.html`, `sw.js` and `assets/images/tizenIcon.png` at their paths: tiles on users' TVs point at them. The same address also keeps users signed in.
- There is no real TV. Say so plainly when something can only be checked on one.
- `legacy/vidaa-1.4.4` is the fork before this structure.
