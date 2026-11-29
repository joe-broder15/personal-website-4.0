# personal-website-4.0

`nix run` starts the dev server at http://localhost:8080.

`nix build` writes the static site to `result/`.

A post is a markdown file in `src/posts/` with `title` and `date` in the front matter. The filename is the URL slug. Posts show up on `/blog/`, newest first.

`joebroder.jpg` and `joe-broder-resume.pdf` are not in the repo. Put them in `src/` and Eleventy copies them through. For `nix build`, `git add` those files first, because flakes ignore untracked files. Until then the photo and the resume link 404.

After a change to `package-lock.json`, delete `node_modules` (or run `npm ci`) before `nix run`. `nix run` installs dependencies only when `node_modules` is missing.
