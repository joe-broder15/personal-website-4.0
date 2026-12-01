import fs from "node:fs";

// Same container syntax as hellion-neocities: a fence such as
// `:::: content-section` becomes `<div class="content-section">`, and the
// body inside the fence stays Markdown. Marker length nests the fences.
function markdownContainer(md, name, options = {}) {
  const minMarkers = 3;
  const marker = options.marker || ":";
  const markerChar = marker.charCodeAt(0);
  const markerLen = marker.length;
  const validate = options.validate || ((params) => params.trim().split(" ", 2)[0] === name);
  const render = options.render || ((tokens, idx, opts, env, self) => {
    if (tokens[idx].nesting === 1) tokens[idx].attrJoin("class", name);
    return self.renderToken(tokens, idx, opts, env, self);
  });

  function container(state, startLine, endLine, silent) {
    let start = state.bMarks[startLine] + state.tShift[startLine];
    let max = state.eMarks[startLine];
    if (markerChar !== state.src.charCodeAt(start)) return false;

    let pos = start + 1;
    for (; pos <= max; pos += 1) {
      if (marker[(pos - start) % markerLen] !== state.src[pos]) break;
    }

    const markerCount = Math.floor((pos - start) / markerLen);
    if (markerCount < minMarkers) return false;
    pos -= (pos - start) % markerLen;

    const markup = state.src.slice(start, pos);
    const params = state.src.slice(pos, max);
    if (!validate(params, markup)) return false;
    if (silent) return true;

    let nextLine = startLine;
    let autoClosed = false;
    for (;;) {
      nextLine += 1;
      if (nextLine >= endLine) break;

      start = state.bMarks[nextLine] + state.tShift[nextLine];
      max = state.eMarks[nextLine];
      if (start < max && state.sCount[nextLine] < state.blkIndent) break;
      if (markerChar !== state.src.charCodeAt(start)) continue;
      if (state.sCount[nextLine] - state.blkIndent >= 4) continue;

      pos = start + 1;
      for (; pos <= max; pos += 1) {
        if (marker[(pos - start) % markerLen] !== state.src[pos]) break;
      }
      if (Math.floor((pos - start) / markerLen) < markerCount) continue;

      pos -= (pos - start) % markerLen;
      pos = state.skipSpaces(pos);
      if (pos < max) continue;

      autoClosed = true;
      break;
    }

    const oldParent = state.parentType;
    const oldLineMax = state.lineMax;
    state.parentType = "container";
    state.lineMax = nextLine;

    const open = state.push(`container_${name}_open`, "div", 1);
    open.markup = markup;
    open.block = true;
    open.info = params;
    open.map = [startLine, nextLine];

    state.md.block.tokenize(state, startLine + 1, nextLine);

    const close = state.push(`container_${name}_close`, "div", -1);
    close.markup = state.src.slice(start, pos);
    close.block = true;

    state.parentType = oldParent;
    state.lineMax = oldLineMax;
    state.line = nextLine + (autoClosed ? 1 : 0);
    return true;
  }

  md.block.ruler.before("fence", `container_${name}`, container, {
    alt: ["paragraph", "reference", "blockquote", "list"],
  });
  md.renderer.rules[`container_${name}_open`] = render;
  md.renderer.rules[`container_${name}_close`] = render;
}

export default function (eleventyConfig) {
  eleventyConfig.amendLibrary("md", (md) => {
    md.use(markdownContainer, "dynamic", {
      validate: () => true,
      render(tokens, idx) {
        const token = tokens[idx];
        return token.nesting === 1
          ? `<div class="${token.info.trim()}">`
          : "</div>";
      },
    });
  });

  eleventyConfig.addPassthroughCopy("src/css/site.css");
  eleventyConfig.addWatchTarget("src/css/");

  // LiteSpeed returns 500 for /css/site.css even when the file is present
  // and current. The HTML documents are served, so the rules go in the page.
  eleventyConfig.addShortcode("inlineCss", () => {
    const css = fs.readFileSync("src/css/site.css", "utf8").replaceAll("</style", "<\\/style");
    return `<style>${css}</style>`;
  });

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
