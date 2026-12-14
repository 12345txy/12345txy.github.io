"""Build blog posts, portfolio, shared navigation and legacy redirects.

Each note starts with a front-matter block:

    ---
    title: My title
    date: 2026-11-26
    summary: One sentence shown in lists.
    tags: vLLM, Inference
    lang: zh            # zh or en
    draft: true         # drafts are skipped unless --drafts is passed
    ---

Usage: python3 scripts/build_blog.py [--drafts]
"""

from datetime import date
from html import escape
import hashlib
import math
from pathlib import Path
import re
import sys

import markdown

ROOT = Path(__file__).resolve().parents[1]
NOTES = ROOT / "blog"
LEGACY = ROOT / "notes"  # old URLs (the blog was called Notes); keep redirect stubs so links never 404
LEGACY_SLUGS = {"vllm-prefix-cache-silent-bug"}  # posts published before the rename
HLJS = "https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0"


def asset_version(name):
    return hashlib.sha1((ROOT / "assets" / name).read_bytes()).hexdigest()[:10]


def parse(path):
    text = path.read_text(encoding="utf-8")
    match = re.match(r"---\n(.*?)\n---\n", text, re.S)
    if not match:
        raise ValueError(f"{path.name}: missing front matter")
    meta = {}
    for line in match.group(1).splitlines():
        key, sep, value = line.partition(":")
        if sep:
            meta[key.strip()] = value.split("#", 1)[0].strip()
    for key in ("title", "date", "summary"):
        if not meta.get(key):
            raise ValueError(f"{path.name}: front matter needs '{key}'")
    body = text[match.end():]
    return {
        "slug": path.stem,
        "title": meta["title"],
        "date": date.fromisoformat(meta["date"]),
        "summary": meta["summary"],
        "tags": [t.strip() for t in meta.get("tags", "").split(",") if t.strip()],
        "lang": "zh" if meta.get("lang", "en") == "zh" else "en",
        "draft": meta.get("draft", "false").lower() == "true",
        "body": body,
    }


def reading_minutes(note):
    plain = re.sub(r"```.*?```", "", note["body"], flags=re.S)
    cjk = len(re.findall(r"[一-鿿]", plain))
    words = len(re.findall(r"[A-Za-z0-9_]+", plain))
    return max(1, math.ceil(cjk / 400 + words / 220))


def tags_html(tags):
    return "".join(f'<span class="note-tag">{escape(t)}</span>' for t in tags)


def page(title, description, body, css_v, extra_head="", section="blog"):
    # Use the same navigation on the homepage, portfolio, blog and posts.
    home = (ROOT / "index.html").read_text(encoding="utf-8")
    header = home[home.index('  <header class="topbar">'):home.index('  </header>') + len('  </header>')]
    header = re.sub(r'<!-- blog-nav:start -->(.*?)<!-- blog-nav:end -->', lambda m: m[1].strip(), header, flags=re.S)
    header = header.replace(' data-portfolio', '')
    header = header.replace('href="#', 'href="../index.html#')
    header = header.replace('src="assets/', 'src="../assets/').replace('href="assets/', 'href="../assets/')
    for path in ('portfolio/', 'blog/index.html'):
        current = ' aria-current="page"' if path.startswith(section + "/") else ''
        header = header.replace(f'href="{path}"', f'href="../{path}"{current}')
    return f'''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="{escape(description, quote=True)}">
  <title>{escape(title)}</title>
  <link rel="icon" href="../assets/favicon-32.png" type="image/png" sizes="32x32">
  <link rel="icon" href="../assets/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="../assets/apple-touch-icon.png">
  <link rel="stylesheet" href="../assets/style.css?v={css_v}">
  <script defer src="../assets/site.js?v={asset_version('site.js')}"></script>{extra_head}
</head>
<body class="{section}-page">
  <a href="#content" class="skip-link"><span class="en">Skip to content</span><span class="zh">跳到正文</span></a>
{header}
{body}
  <footer class="wrap foot"><a href="../">← Xinyu Tan</a><span>© Xinyu Tan</span></footer>
</body>
</html>
'''


def note_page(note, css_v):
    md = markdown.Markdown(extensions=["fenced_code", "tables", "toc", "sane_lists"],
                           extension_configs={"toc": {"permalink": "#", "permalink_title": "Link", "toc_depth": "2-3"}})
    content = md.convert(note["body"])
    hl = (f'\n  <link rel="stylesheet" href="{HLJS}/styles/github.min.css" media="(prefers-color-scheme: light)">'
          f'\n  <link rel="stylesheet" href="{HLJS}/styles/github-dark.min.css" media="(prefers-color-scheme: dark)">'
          f'\n  <script defer src="{HLJS}/highlight.min.js" onload="hljs.highlightAll()"></script>')
    draft = '<p class="note-draft">DRAFT · 草稿，未发布</p>' if note["draft"] else ""
    lang = 'zh-CN' if note['lang'] == 'zh' else 'en'
    toc = f'''<aside class="contents"><details open><summary><span class="en">On this page</span><span class="zh">文章目录</span></summary>{md.toc}</details></aside>''' if md.toc_tokens else ''
    body = f'''  <div class="reading-progress" aria-hidden="true"></div>
  <main id="content" class="wrap reading">
    <article class="article" lang="{lang}">
      <a class="article-back" href="index.html">← <span class="en">Blog</span><span class="zh">博客</span></a>
      {draft}<h1>{escape(note['title'])}</h1>
      <div class="metadata"><time>{note['date'].isoformat()}</time><span class="en">{reading_minutes(note)} min read</span><span class="zh">约 {reading_minutes(note)} 分钟</span>{tags_html(note['tags'])}</div>
      <div class="article-body">
{content}
      </div>
    </article>
    {toc}
  </main>'''
    return page(f"{note['title']} · Xinyu Tan", note['summary'], body, css_v, hl)


def index_page(notes, css_v):
    items = []
    for note in notes:
        lang = 'zh-CN' if note['lang'] == 'zh' else 'en'
        items.append(f'''      <li>
        <a class="post" href="{note['slug']}.html">
          <time>{note['date'].isoformat()}</time>
          <div lang="{lang}">
            <h2>{escape(note['title'])}</h2>
            <p>{escape(note['summary'])}</p>
            <div class="metadata"><span class="en">{reading_minutes(note)} min read</span><span class="zh">约 {reading_minutes(note)} 分钟</span>{tags_html(note['tags'])}</div>
          </div>
          <svg aria-hidden="true"><use href="../assets/ui.svg#diagonal"/></svg>
        </a>
      </li>''')
    posts = "\n".join(items)
    body = f'''  <main class="wrap notebook" id="content">
    <div class="page-title">
      <h1><span class="en">Blog</span><span class="zh">博客</span></h1>
      <p><span class="en">Field notes on training, serving and evaluating language models.</span><span class="zh">记录大模型训练、推理部署和评测中的工程实践。</span></p>
    </div>
    <ul class="notes-list">
{posts}
    </ul>
  </main>'''
    return page("Blog · Xinyu Tan", "Blog posts by Xinyu Tan.", body, css_v)


def build_portfolio(css_v):
    body = (ROOT / "scripts" / "portfolio.html").read_text(encoding="utf-8").rstrip()
    html = page("AI Portfolio · 个人AI作品集 · Xinyu Tan", "Interactive 3D works by Xinyu Tan, including Peking University’s West Gate in autumn.", body, css_v, section="portfolio")
    target = ROOT / "portfolio" / "index.html"
    target.parent.mkdir(exist_ok=True)
    target.write_text(html, encoding="utf-8")


def redirect_page(target):
    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Moved</title>
  <link rel="canonical" href="{target}">
  <meta name="robots" content="noindex">
  <meta http-equiv="refresh" content="0; url={target}">
  <script>location.replace("{target}" + location.hash)</script>
</head>
<body><p>This page moved to <a href="{target}">{target}</a>.</p></body>
</html>
"""


def write_legacy_redirects(notes):
    LEGACY.mkdir(exist_ok=True)
    keep = {"index.html"}
    (LEGACY / "index.html").write_text(redirect_page("../blog/index.html"), encoding="utf-8")
    for note in notes:
        if note["slug"] not in LEGACY_SLUGS:
            continue
        name = f"{note['slug']}.html"
        (LEGACY / name).write_text(redirect_page(f"../blog/{name}"), encoding="utf-8")
        keep.add(name)
    for stale in LEGACY.glob("*.html"):
        if stale.name not in keep:
            stale.unlink()


def replace_block(html, key, content):
    start, end = f"<!-- {key}:start -->", f"<!-- {key}:end -->"
    before, found, tail = html.partition(start)
    _, closing, after = tail.partition(end)
    if not found or not closing:
        raise ValueError(f"Missing HTML markers for {key}")
    return f"{before}{start}\n{content}\n{end}{after}"


def main():
    include_drafts = "--drafts" in sys.argv[1:]
    notes = [parse(p) for p in sorted(NOTES.glob("*.md")) if p.name.lower() != "readme.md"]
    shown = sorted((n for n in notes if include_drafts or not n["draft"]), key=lambda n: n["date"], reverse=True)
    css_v = asset_version("style.css")

    home = ROOT / "index.html"
    html = home.read_text(encoding="utf-8")
    nav = ('<a href="blog/index.html"><span class="en">Blog</span><span class="zh">博客</span></a>'
           if shown else "")
    home.write_text(replace_block(html, "blog-nav", nav), encoding="utf-8")
    build_portfolio(css_v)
    keep = {"index.html"}
    for note in shown:
        out = NOTES / f"{note['slug']}.html"
        out.write_text(note_page(note, css_v), encoding="utf-8")
        keep.add(out.name)
    for stale in NOTES.glob("*.html"):
        if stale.name not in keep:
            stale.unlink()
    (NOTES / "index.html").write_text(index_page(shown, css_v), encoding="utf-8")
    write_legacy_redirects(shown)

    print(f"blog: {len(shown)} built ({sum(n['draft'] for n in shown)} drafts), {len(notes)} sources")


if __name__ == "__main__":
    main()
