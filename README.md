# personal-website-4.0

`nix run` starts the dev server at http://localhost:8080.

`nix build` writes the static site to `result/`.

A post is a markdown file in `src/posts/` with `title` and `date` in the front matter. The filename is the URL slug. Posts show up on `/blog/`, newest first.

The homepage photo is `src/joebroder.jpg` and the resume is `src/joe-broder-resume.pdf`. Eleventy copies both to the site root, and the homepage links the resume as `joe-broder-resume.pdf`. Flakes ignore untracked files, so a replacement photo or resume has to be committed before `nix build` includes it.

After a change to `package-lock.json`, delete `node_modules` (or run `npm ci`) before `nix run`. `nix run` installs dependencies only when `node_modules` is missing.
