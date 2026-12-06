// data/raw/*.html -> data/pages/*.md : main article only, headings and fenced code kept, canonical URL in front matter.
import fs from "node:fs";
import path from "node:path";
import * as cheerio from "cheerio";
import TurndownService from "turndown";
// @ts-expect-error no types for the gfm plugin
import { gfm } from "turndown-plugin-gfm";
import { RAW, PAGES, DATA, mkdir, urlOfSlug } from "./lib.js";

mkdir(PAGES);
const td = new TurndownService({ headingStyle: "atx", codeBlockStyle: "fenced", bulletListMarker: "-" });
td.use(gfm);
td.addRule("highlight", {
  filter: (n) => n.nodeName === "DIV" && /\bhighlight\b/.test(n.getAttribute("class") ?? ""),
  replacement: (_c, n) => {
    const el = n as unknown as { querySelector(s: string): { textContent: string } | null; getAttribute(a: string): string | null; parentNode?: { getAttribute?: (a: string) => string | null } };
    const code = el.querySelector("code")?.textContent ?? "";
    const lang = (el.getAttribute("class") ?? "").match(/language-(\w+)/)?.[1] ?? (el.parentNode?.getAttribute?.("class") ?? "").match(/language-(\w+)/)?.[1] ?? "";
    return `\n\n\`\`\`${lang}\n${code.replace(/\n+$/, "")}\n\`\`\`\n\n`;
  },
});

let pages = 0, chars = 0, codeBlocks = 0, headings = 0, rawBytes = 0;
const rows: { slug: string; title: string; rawBytes: number; mdBytes: number }[] = [];
for (const f of fs.readdirSync(RAW).filter((x) => x.endsWith(".html"))) {
  const slug = f.replace(/\.html$/, "");
  const html = fs.readFileSync(path.join(RAW, f), "utf8");
  const $ = cheerio.load(html);
  const art = $("article.md-content__inner").first();
  if (!art.length) { console.log("no article in", f); continue; }
  art.find(".headerlink, .md-source-file, .md-content__button, button, script, style, nav").remove();
  art.find("details").each((_, d) => { if (/AI coding agents/i.test($(d).find("summary").first().text())) $(d).remove(); });
  const title = art.find("h1").first().text().replace(/\s+/g, " ").trim() || slug;
  const md = td.turndown(art.html() ?? "").replace(new RegExp("</?(font|span)[^>]*>", "g"), "").replace(/\n{3,}/g, "\n\n").trim() + "\n";
  const canonical = $('link[rel="canonical"]').attr("href") ?? urlOfSlug(slug);
  fs.writeFileSync(path.join(PAGES, slug + ".md"), `---\nurl: ${canonical}\ntitle: ${JSON.stringify(title)}\n---\n\n${md}`);
  pages++; chars += md.length; rawBytes += html.length;
  codeBlocks += (md.match(/^```/gm) ?? []).length / 2; headings += (md.match(/^#{1,6} /gm) ?? []).length;
  rows.push({ slug, title, rawBytes: html.length, mdBytes: md.length });
}
fs.writeFileSync(path.join(DATA, "clean-stats.json"), JSON.stringify({ pages, rawHtmlBytes: rawBytes, markdownChars: chars, codeBlocks, headings, rows }, null, 1));
console.log(`cleaned ${pages} pages: HTML ${(rawBytes / 1e6).toFixed(2)} MB -> Markdown ${(chars / 1e6).toFixed(2)} MB, ${headings} headings, ${codeBlocks} code blocks`);
