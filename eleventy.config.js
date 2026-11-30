import fs from "node:fs";

export default function (eleventyConfig) {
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
