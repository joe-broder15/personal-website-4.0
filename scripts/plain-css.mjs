// Tailwind's minified stylesheet is one ~10KB line and uses @layer,
// @property, oklch(), and rgb(from ...). LiteSpeed on the host serves
// ordinary CSS, and returns 500 for that file even after its modification
// time is current. Rewrite it to the same declarations as short, plain rules.
import fs from "node:fs";

const path = process.argv[2] ?? "src/css/site.css";
const source = fs.readFileSync(path, "utf8");
fs.writeFileSync(path, plainCss(source));

export function plainCss(css) {
  const rules = parseStatements(css).flatMap(normalize);
  const text = `${rules.join("\n")}\n`;
  const longest = Math.max(...text.split("\n").map((line) => line.length));
  if (longest > 2000) {
    throw new Error(`CSS line is ${longest} characters`);
  }
  for (const token of ["@layer", "@property", "@supports", "oklch(", "color-mix(", "rgb(from", "-apple-pay-button"]) {
    if (text.includes(token)) {
      throw new Error(`CSS still contains ${token}`);
    }
  }
  if (/\bselect\b/.test(text)) {
    throw new Error("CSS still contains a select selector");
  }
  return text;
}

function normalize(statement) {
  const text = statement.trim();
  if (!text) return [];
  if (text.startsWith("/*")) return [text];

  const head = prelude(text);
  const body = blockBody(text);
  if (head.startsWith("@property")) return [];
  if (head.startsWith("@layer") && body === null) return [];
  if (head.startsWith("@layer")) return parseStatements(body).flatMap(normalize);
  if (head.startsWith("@supports")) {
    if (text.includes("color-mix(") || text.includes("-apple-pay-button")) return [];
    return parseStatements(body).flatMap(normalize);
  }

  const withoutSelect = dropSelect(text);
  if (withoutSelect === null) return [];
  return [breakRule(replaceOklch(withoutSelect))];
}

function parseStatements(css) {
  const statements = [];
  let i = 0;
  while (i < css.length) {
    while (i < css.length && /\s/.test(css[i])) i += 1;
    if (i >= css.length) break;
    if (css.startsWith("/*", i)) {
      const end = css.indexOf("*/", i + 2);
      const stop = end === -1 ? css.length : end + 2;
      statements.push(css.slice(i, stop));
      i = stop;
      continue;
    }
    const start = i;
    let quote = null;
    let escape = false;
    let depth = 0;
    for (; i < css.length; i += 1) {
      const char = css[i];
      if (escape) {
        escape = false;
        continue;
      }
      if (char === "\\") {
        escape = true;
        continue;
      }
      if (quote) {
        if (char === quote) quote = null;
        continue;
      }
      if (char === "'" || char === "\"") {
        quote = char;
        continue;
      }
      if (char === "{") {
        depth += 1;
        continue;
      }
      if (char === "}") {
        depth -= 1;
        if (depth === 0) {
          i += 1;
          break;
        }
        continue;
      }
      if (char === ";" && depth === 0) {
        i += 1;
        break;
      }
    }
    statements.push(css.slice(start, i));
  }
  return statements;
}

function prelude(statement) {
  const open = indexOfUnquoted(statement, "{");
  return (open === -1 ? statement : statement.slice(0, open)).trim();
}

function blockBody(statement) {
  const open = indexOfUnquoted(statement, "{");
  if (open === -1) return null;
  const close = lastUnquoted(statement, "}");
  return statement.slice(open + 1, close);
}

function dropSelect(rule) {
  const open = indexOfUnquoted(rule, "{");
  if (open === -1) return rule;
  const selector = rule.slice(0, open);
  const body = rule.slice(open);
  const parts = splitTop(selector, ",").map((part) => part.trim()).filter((part) => part && !/\bselect\b/.test(part));
  if (parts.length === 0) return null;
  return `${parts.join(",")}${body}`;
}

function breakRule(rule) {
  let out = "";
  let quote = null;
  let escape = false;
  for (const char of rule) {
    out += char;
    if (escape) {
      escape = false;
      continue;
    }
    if (char === "\\") {
      escape = true;
      continue;
    }
    if (quote) {
      if (char === quote) quote = null;
      continue;
    }
    if (char === "'" || char === "\"") {
      quote = char;
      continue;
    }
    if (char === "{" || char === ";" || char === "}") out += "\n";
  }
  return out.trim();
}

function replaceOklch(rule) {
  return rule.replace(/oklch\(\s*([^)]+)\)/g, (_match, args) => oklchToHex(args));
}

function oklchToHex(args) {
  const parts = args.trim().split(/\s+/);
  const lightness = parts[0].endsWith("%") ? Number(parts[0].slice(0, -1)) / 100 : Number(parts[0]);
  const chroma = parts[1] === "none" ? 0 : Number(parts[1]);
  if (!Number.isFinite(lightness) || chroma !== 0) {
    throw new Error(`unsupported oklch(${args})`);
  }
  // Chroma 0 is a gray: OKLab a=b=0 collapses to the same linear channel.
  const linear = lightness ** 3;
  const encoded = encodeSrgb(linear);
  const hex = encoded.toString(16).padStart(2, "0");
  return `#${hex}${hex}${hex}`;
}

function encodeSrgb(value) {
  const clamped = Math.min(1, Math.max(0, value));
  const gamma = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055;
  return Math.round(Math.min(1, Math.max(0, gamma)) * 255);
}

function splitTop(value, separator) {
  const parts = [];
  let quote = null;
  let escape = false;
  let depth = 0;
  let start = 0;
  for (let i = 0; i < value.length; i += 1) {
    const char = value[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (char === "\\") {
      escape = true;
      continue;
    }
    if (quote) {
      if (char === quote) quote = null;
      continue;
    }
    if (char === "'" || char === "\"") {
      quote = char;
      continue;
    }
    if (char === "(" || char === "[") {
      depth += 1;
      continue;
    }
    if (char === ")" || char === "]") {
      depth -= 1;
      continue;
    }
    if (char === separator && depth === 0) {
      parts.push(value.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(value.slice(start));
  return parts;
}

function indexOfUnquoted(value, target) {
  let quote = null;
  let escape = false;
  for (let i = 0; i < value.length; i += 1) {
    const char = value[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (char === "\\") {
      escape = true;
      continue;
    }
    if (quote) {
      if (char === quote) quote = null;
      continue;
    }
    if (char === "'" || char === "\"") {
      quote = char;
      continue;
    }
    if (char === target) return i;
  }
  return -1;
}

function lastUnquoted(value, target) {
  let quote = null;
  let escape = false;
  let found = -1;
  for (let i = 0; i < value.length; i += 1) {
    const char = value[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (char === "\\") {
      escape = true;
      continue;
    }
    if (quote) {
      if (char === quote) quote = null;
      continue;
    }
    if (char === "'" || char === "\"") {
      quote = char;
      continue;
    }
    if (char === target) found = i;
  }
  return found;
}
