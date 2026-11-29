# Eleventy and Tailwind Rebuild Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the personal site with Eleventy and Tailwind, a Nix flake for `nix run` and `nix build`, and a markdown blog listed newest first.

**Architecture:** Eleventy reads `src/` and writes `_site/`. Tailwind compiles `src/styles/site.css` into `src/css/site.css` before Eleventy copies that file to `/css/site.css`. `nix build` runs that pipeline via `buildNpmPackage` and publishes `_site` as the package output. `nix run` starts the same pipeline in watch mode from the repo root.

**Tech Stack:** Eleventy 3.1.8, Tailwind CSS 4.3.5, `@tailwindcss/cli` 4.3.5, concurrently 10.0.7, Node.js 24 (`pkgs.nodejs_24` on `nixos-26.11`, currently 24.22.3), Nix flakes.

## Global Constraints

- Eleventy 3, Nunjucks layouts, built-in Markdown.
- Tailwind CSS 4, compiled with `@tailwindcss/cli`. Templates use Tailwind utilities only.
- `src/styles/site.css` contains only the Tailwind import and an `@source` glob. No handwritten CSS, no web font, no animations, no typography plugin, no second theme. A later pass will restyle the site.
- Colors: page `neutral-950`, body text `neutral-300`, headings `neutral-100`, link buttons with a light border and light text that fill light and turn the text dark on hover, italic blockquotes with a left border, section headings with a bottom border.
- Content column max width 850px. Font is Tailwind’s default sans stack.
- Homepage prose is copied from the current `index.html`. Do not rewrite it. Footer text is `© 2026 Joseph Broder. All rights reserved.`
- Link row order: Resume (`joe-broder-resume.pdf`), LinkedIn (`https://www.linkedin.com/in/jdbroder/`), Email (`mailto:joe.broder@proton.me`), GitHub (`https://github.com/joe-broder15`), Blog (`/blog/`). Same tab.
- Photo path `joebroder.jpg`, alt text `Joseph Broder Profile Picture`. Beside the name at 768px and up. Stacked and centered below that. About 220px, smaller on narrow screens.
- Blog list is the `post` collection sorted newest first. Each row is one link whose text is the title and the date, formatted `November 28, 2026`. The front-matter calendar date is the date shown (UTC, so `2026-11-28` must not display as November 27).
- Empty blog copy is `No articles yet.`
- A post is markdown in `src/posts/` with `title` and `date`. `src/posts/posts.json` sets layout `post.njk`, permalink `/blog/{{ page.fileSlug }}/`, and tag `post`.
- One sample post ships: title `Sample post`, date `2026-11-28`, slug `/blog/sample/`. Its body says the file is a sample living in `src/posts/` and can be deleted. No invented biography.
- `@11ty/eleventy`, `tailwindcss`, `@tailwindcss/cli`, and `concurrently` are exact-version devDependencies. The Nix build sets `NODE_ENV=development` so `npm ci` installs them.
- Flake input `github:NixOS/nixpkgs/nixos-26.11`. Systems `x86_64-linux` and `aarch64-linux`.
- `nix run` from the repo root starts the dev server on port 8080. If `node_modules` is missing it runs `npm ci`; otherwise it reuses `node_modules`.
- Do not create `joebroder.jpg` or `joe-broder-resume.pdf`. Copy them through only when they exist.
- No tags, excerpts, drafts, RSS, pagination, search, comments, or a JavaScript bundler.
- No test framework. `nix build` and file checks are the verification.

---

### Task 1: Nix, Eleventy, and Tailwind stub

**Files:**
- Create: `package.json`
- Create: `package-lock.json` (generated)
- Create: `flake.nix`
- Create: `flake.lock` (generated)
- Create: `.gitignore`
- Create: `eleventy.config.js`
- Create: `src/styles/site.css`
- Create: `src/_includes/base.njk`
- Create: `src/index.njk`
- Delete: none yet (`index.html` stays until Task 2 replaces the homepage)

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces:
  - `postDate` Eleventy filter: `(value: Date | string) => string`. `en-US` long date, `timeZone: "UTC"`.
  - Passthrough: `src/css/site.css` → `/css/site.css`. `src/joebroder.jpg` and `src/joe-broder-resume.pdf` only when those files exist. Input directory `src` is stripped, so `src/css/site.css` is served at `/css/site.css`.
  - Layout `src/_includes/base.njk` renders `content` and the 2026 footer. The document title is `pageTitle` when that variable is set, otherwise `title`.
  - npm scripts `build` and `dev`.
  - `packages.default`: static site. `apps.default`: dev server. `devShells.default`: Node.js 24.

- [ ] **Step 1: Write `.gitignore`**

```gitignore
node_modules/
_site/
src/css/
result
```

- [ ] **Step 2: Write `package.json`**

```json
{
  "name": "personal-website",
  "version": "4.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "build": "tailwindcss -i src/styles/site.css -o src/css/site.css --minify && eleventy",
    "dev": "tailwindcss -i src/styles/site.css -o src/css/site.css && concurrently -k \"tailwindcss -i src/styles/site.css -o src/css/site.css --watch\" \"eleventy --serve --port=8080\""
  },
  "devDependencies": {
    "@11ty/eleventy": "3.1.8",
    "@tailwindcss/cli": "4.3.5",
    "concurrently": "10.0.7",
    "tailwindcss": "4.3.5"
  }
}
```

- [ ] **Step 3: Write `src/styles/site.css`**

```css
@import "tailwindcss";
@source "../**/*.{njk,md,html}";
```

- [ ] **Step 4: Write `eleventy.config.js`**

```js
import fs from "node:fs";

export default function (eleventyConfig) {
  eleventyConfig.addPassthroughCopy("src/css/site.css");
  eleventyConfig.addWatchTarget("src/css/");

  for (const file of ["src/joebroder.jpg", "src/joe-broder-resume.pdf"]) {
    if (fs.existsSync(file)) {
      eleventyConfig.addPassthroughCopy(file);
    }
  }

  eleventyConfig.addFilter("postDate", (value) => {
    const date = value instanceof Date ? value : new Date(value);
    return new Intl.DateTimeFormat("en-US", {
      timeZone: "UTC",
      year: "numeric",
      month: "long",
      day: "numeric",
    }).format(date);
  });

  return {
    dir: {
      input: "src",
      includes: "_includes",
      output: "_site",
    },
    htmlTemplateEngine: "njk",
    markdownTemplateEngine: "njk",
  };
}
```

- [ ] **Step 5: Write `src/_includes/base.njk`**

```njk
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{% if pageTitle %}{{ pageTitle }}{% else %}{{ title }}{% endif %}</title>
  <link rel="stylesheet" href="/css/site.css">
</head>
<body class="bg-neutral-950 font-sans text-neutral-300">
  <div class="mx-auto max-w-[850px] px-4 py-8 md:px-10 md:py-16">
    {{ content | safe }}
    <footer class="mt-12 border-t border-neutral-800 pt-6 text-center text-sm text-neutral-400">
      <p>© 2026 Joseph Broder. All rights reserved.</p>
    </footer>
  </div>
</body>
</html>
```

- [ ] **Step 6: Write the stub `src/index.njk`**

```njk
---
title: Joseph Broder
---
<h1 class="text-4xl font-bold text-neutral-100">Joseph Broder</h1>
```

- [ ] **Step 7: Write `flake.nix`**

`installPhase` is set, so nixpkgs skips `npmInstallHook` (that hook packs an npm library). `npmBuildHook` still runs `npm run build`. `env` is merged by `buildNpmPackage`.

```nix
{
  description = "Joseph Broder personal site";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.11";

  outputs = { self, nixpkgs }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" ];
      each = fn:
        nixpkgs.lib.genAttrs systems (system:
          fn nixpkgs.legacyPackages.${system});
    in
    {
      packages = each (pkgs:
        let
          fs = pkgs.lib.fileset;
        in
        {
          default = pkgs.buildNpmPackage {
            pname = "personal-website";
            version = "4.0.0";
            src = fs.toSource {
              root = ./.;
              fileset = fs.unions [
                ./package.json
                ./package-lock.json
                ./eleventy.config.js
                ./src
              ];
            };
            npmDepsHash = pkgs.lib.fakeHash;
            env.NODE_ENV = "development";
            installPhase = ''
              mkdir -p "$out"
              cp -r _site/. "$out/"
            '';
          };
        });

      apps = each (pkgs: {
        default = {
          type = "app";
          program = pkgs.lib.getExe (pkgs.writeShellApplication {
            name = "dev";
            runtimeInputs = [ pkgs.nodejs_24 ];
            text = ''
              if [ ! -d node_modules ]; then
                npm ci
              fi
              npm run dev
            '';
          });
        };
      });

      devShells = each (pkgs: {
        default = pkgs.mkShell {
          packages = [ pkgs.nodejs_24 ];
        };
      });
    };
}
```

- [ ] **Step 8: Create the lockfile**

Run from the repo root. This evaluates `devShells` only. Do not `nix build` yet: `packages.default` needs `package-lock.json`.

```bash
nix develop -c npm install --package-lock-only
```

Expected: exit 0. `package-lock.json` and `flake.lock` exist. `node_modules/` does not.

- [ ] **Step 9: Learn `npmDepsHash`**

```bash
nix build
```

Expected: FAIL. The log contains `got:` and a `sha256-` value. Replace `npmDepsHash = pkgs.lib.fakeHash;` with `npmDepsHash = "<that sha256- value>";` including the quotes.

- [ ] **Step 10: Build**

```bash
nix build
test -f result/index.html
test -f result/css/site.css
grep -q "Joseph Broder" result/index.html
grep -q "© 2026 Joseph Broder. All rights reserved." result/index.html
grep -q "bg-neutral-950" result/css/site.css
```

Expected: exit 0.

- [ ] **Step 11: Commit**

```bash
git add .gitignore package.json package-lock.json flake.nix flake.lock eleventy.config.js src
git commit -m "$(cat <<'EOF'
Add a Nix-built Eleventy and Tailwind stub of the site.

EOF
)"
```

---

### Task 2: Homepage

**Files:**
- Modify: `src/index.njk`
- Delete: `index.html`

**Interfaces:**
- Consumes: `base.njk` from Task 1 (`title`, `content`, footer, stylesheet).
- Produces: `/` with the current homepage copy, the five-link row, and the responsive header. Document title `Joseph Broder`.

- [ ] **Step 1: Confirm the stub does not yet have the bio**

```bash
grep -q "About Me" result/index.html
```

Expected: FAIL (exit 1). The stub has the name only.

- [ ] **Step 2: Replace `src/index.njk`**

```njk
---
title: Joseph Broder
---
<section class="flex flex-col items-center gap-6 text-center md:flex-row md:items-center md:gap-10 md:text-left">
  <img src="joebroder.jpg" alt="Joseph Broder Profile Picture" class="h-[150px] w-[150px] rounded-lg object-cover sm:h-[180px] sm:w-[180px] md:h-[220px] md:w-[220px]">
  <div>
    <h1 class="text-4xl font-bold text-neutral-100 md:text-5xl">Joseph Broder</h1>
    <div class="mt-6 flex flex-wrap justify-center gap-3 md:justify-start">
      <a class="inline-flex items-center rounded border border-neutral-300 px-4 py-2 font-medium text-neutral-100 hover:bg-neutral-100 hover:text-neutral-950" href="joe-broder-resume.pdf">Resume</a>
      <a class="inline-flex items-center rounded border border-neutral-300 px-4 py-2 font-medium text-neutral-100 hover:bg-neutral-100 hover:text-neutral-950" href="https://www.linkedin.com/in/jdbroder/">LinkedIn</a>
      <a class="inline-flex items-center rounded border border-neutral-300 px-4 py-2 font-medium text-neutral-100 hover:bg-neutral-100 hover:text-neutral-950" href="mailto:joe.broder@proton.me">Email</a>
      <a class="inline-flex items-center rounded border border-neutral-300 px-4 py-2 font-medium text-neutral-100 hover:bg-neutral-100 hover:text-neutral-950" href="https://github.com/joe-broder15">GitHub</a>
      <a class="inline-flex items-center rounded border border-neutral-300 px-4 py-2 font-medium text-neutral-100 hover:bg-neutral-100 hover:text-neutral-950" href="/blog/">Blog</a>
    </div>
  </div>
</section>

<section class="mt-12">
  <h2 class="mb-6 border-b border-neutral-800 pb-2 text-2xl font-semibold text-neutral-100">About Me</h2>
  <blockquote class="mb-6 border-l-4 border-neutral-300 pl-6 italic text-neutral-400">
    <p>"NSA software engineer and certified exploitation analyst with Top Secret / SCI clearance. Over three years of experience in signals intelligence leading offensive cyber operations against adversaries, reverse engineering state-sponsored software, and developing cutting-edge computer network exploitation tools."</p>
  </blockquote>
  <p class="mb-6 text-lg">That's the official description of my government work (based on the declassification case number in my resume). Beyond that, I'm currently a graduate student at Johns Hopkins University pursuing an M.S. in Computer Science with a concentration in Cybersecurity.</p>
  <p class="mb-6 text-lg">Before joining the DoD, I earned my B.S. in Electrical Engineering and Computer Science from UC Berkeley. While there, I was involved with Blockchain at Berkeley (though I'm not particularly enthusiastic about the current state of the blockchain space—I'm more interested in how we might use it to build a better internet).</p>
  <p class="mb-6 text-lg">During undergrad, I spent about a year at Intel as a security engineer through a summer internship and a 6-month co-op. I implemented firmware-level platform security features for Optane drives as well as standard enterprise SSDs. If your datacenter is using Intel SSDs, I may have built your firmware attestation module.</p>
</section>

<section class="mt-12">
  <h2 class="mb-6 border-b border-neutral-800 pb-2 text-2xl font-semibold text-neutral-100">Technical Interests</h2>
  <p class="mb-4 text-lg">Obviously, I'm interested in cybersecurity, but if you want more specifics:</p>
  <ul class="list-disc space-y-1 pl-6 text-lg">
    <li>Reverse engineering and vulnerability research</li>
    <li>LLM agents and their applications in security</li>
    <li>Computer networking and network forensics</li>
    <li>Operating systems and low-level systems programming</li>
    <li>Security engineering and software development</li>
  </ul>
</section>

<section class="mt-12">
  <h2 class="mb-6 border-b border-neutral-800 pb-2 text-2xl font-semibold text-neutral-100">Hobbies</h2>
  <p class="mb-4 text-lg">Long walks on the beach and other things I like to do:</p>
  <ul class="list-disc space-y-1 pl-6 text-lg">
    <li>Programming and cybersecurity (obviously)</li>
    <li>Following history and current events</li>
    <li>Running random Docker containers on my home server</li>
    <li>3D printing little pieces of garbage</li>
    <li>Exercising and weightlifting</li>
    <li>Watching anime and reading manga (I'm a huge fan of JoJo's Bizarre Adventure)</li>
    <li>Cooking and exploring new cuisines</li>
  </ul>
</section>
```

- [ ] **Step 3: Remove the old page**

```bash
rm index.html
```

`src/index.njk` is now the only homepage. Eleventy does not read the repo root.

- [ ] **Step 4: Rebuild and check the copy**

`npmDepsHash` does not change: source files are not part of the npm hash. `nix build` is enough.

```bash
nix build
grep -q "About Me" result/index.html
grep -q "Technical Interests" result/index.html
grep -q "Hobbies" result/index.html
grep -q "href=\"/blog/\"" result/index.html
grep -q "joe-broder-resume.pdf" result/index.html
grep -q "https://www.linkedin.com/in/jdbroder/" result/index.html
grep -q "mailto:joe.broder@proton.me" result/index.html
grep -q "https://github.com/joe-broder15" result/index.html
grep -q "Johns Hopkins University" result/index.html
grep -q "JoJo's Bizarre Adventure" result/index.html
test ! -f index.html
```

Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add src/index.njk index.html
git commit -m "$(cat <<'EOF'
Restore the homepage copy on the Eleventy layout.

EOF
)"
```

---

### Task 3: Blog, sample post, and README

**Files:**
- Create: `src/blog.njk`
- Create: `src/_includes/post.njk`
- Create: `src/posts/posts.json`
- Create: `src/posts/sample.md`
- Modify: `README.md`

**Interfaces:**
- Consumes: `postDate` filter and `base.njk` from Task 1. Tag `post` is the collection name.
- Produces:
  - `/blog/` document title `Blog — Joseph Broder` via the page’s `title`. Header name links to `/`.
  - Article layout: name links to `/`, Blog links to `/blog/`, then `title`, UTC date, markdown body. `posts.json` sets `pageTitle` to `{{ title }} — Joseph Broder`, which `base.njk` uses as the document title. The visible heading stays `title`.
  - `/blog/sample/` from `src/posts/sample.md`.
  - README describing `nix run`, `nix build`, adding a post, and the missing photo and resume.

- [ ] **Step 1: Confirm the blog is not built yet**

```bash
test -f result/blog/index.html
```

Expected: FAIL (exit 1).

- [ ] **Step 2: Write `src/posts/posts.json`**

The filename must be `posts.json` because it sits in the `posts` directory. Eleventy applies it to every template in that directory. The `post` tag is the collection, not a public tag. Eleventy renders the `pageTitle` string as a template, so the document title is the post title plus ` — Joseph Broder`. The heading on the page still uses `title`.

```json
{
  "layout": "post.njk",
  "permalink": "/blog/{{ page.fileSlug }}/",
  "tags": "post",
  "eleventyComputed": {
    "pageTitle": "{{ title }} — Joseph Broder"
  }
}
```

- [ ] **Step 3: Write `src/_includes/post.njk`**

Child utilities style markdown that Eleventy emits without classes. Tailwind preflight removes default margins.

```njk
---
layout: base.njk
---
<header class="mb-10 flex items-baseline gap-6">
  <a class="text-xl font-semibold text-neutral-100 hover:underline" href="/">Joseph Broder</a>
  <a class="text-neutral-300 hover:underline" href="/blog/">Blog</a>
</header>
<article>
  <h1 class="text-4xl font-bold text-neutral-100">{{ title }}</h1>
  <p class="mt-3 text-neutral-400">{{ date | postDate }}</p>
  <div class="mt-8 text-lg leading-relaxed [&_a]:underline [&_h2]:mb-3 [&_h2]:mt-8 [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:text-neutral-100 [&_p]:mb-4 [&_ul]:mb-4 [&_ul]:list-disc [&_ul]:pl-6">
    {{ content | safe }}
  </div>
</article>
```

- [ ] **Step 4: Write `src/blog.njk`**

`collections.post` is undefined when no file uses the tag. `reversed` flips Eleventy’s oldest-first collection order.

```njk
---
title: Blog — Joseph Broder
permalink: /blog/
---
<header class="mb-10">
  <a class="text-xl font-semibold text-neutral-100 hover:underline" href="/">Joseph Broder</a>
</header>
<h1 class="mb-8 text-4xl font-bold text-neutral-100">Blog</h1>
{% if collections.post and collections.post | length %}
<ul class="space-y-4">
  {% for post in collections.post reversed %}
  <li>
    <a class="text-lg text-neutral-100 hover:underline" href="{{ post.url }}">{{ post.data.title }} <span class="text-neutral-400">{{ post.date | postDate }}</span></a>
  </li>
  {% endfor %}
</ul>
{% else %}
<p class="text-lg">No articles yet.</p>
{% endif %}
```

- [ ] **Step 5: Write `src/posts/sample.md`**

Leave `date` unquoted so Eleventy treats it as a date.

```markdown
---
title: Sample post
date: 2026-11-28
---

Articles on this site are markdown files in `src/posts/`. This file is a sample. Delete it when you add a real post.
```

- [ ] **Step 6: Rebuild and check the blog**

```bash
nix build
grep -q "<title>Blog — Joseph Broder</title>" result/blog/index.html
grep -q "Sample post" result/blog/index.html
grep -q "November 28, 2026" result/blog/index.html
grep -q "href=\"/blog/sample/\"" result/blog/index.html
grep -q "<title>Sample post — Joseph Broder</title>" result/blog/sample/index.html
grep -q "markdown files in" result/blog/sample/index.html
grep -q "src/posts/" result/blog/sample/index.html
grep -q "November 28, 2026" result/blog/sample/index.html
grep -q "href=\"/blog/\"" result/blog/sample/index.html
```

Expected: exit 0. `November 28, 2026` on the article page is the UTC-date check.

- [ ] **Step 7: Replace `README.md`**

```markdown
# personal-website-4.0

`nix run` starts the dev server at http://localhost:8080.

`nix build` writes the static site to `result/`.

A post is a markdown file in `src/posts/` with `title` and `date` in the front matter. The filename is the URL slug. Posts show up on `/blog/`, newest first.

`joebroder.jpg` and `joe-broder-resume.pdf` are not in the repo. Put them in `src/` and Eleventy copies them through. Until then the photo and the resume link 404.

After a change to `package-lock.json`, delete `node_modules` (or run `npm ci`) before `nix run`. `nix run` installs dependencies only when `node_modules` is missing.
```

- [ ] **Step 8: Commit**

```bash
git add src/blog.njk src/_includes/post.njk src/posts README.md
git commit -m "$(cat <<'EOF'
Add a markdown blog and document the Nix commands.

EOF
)"
```
