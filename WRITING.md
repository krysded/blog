# How to write a blog post

Posts live in `content/posts/`. Every push to `main` deploys automatically to
https://vratislav.svejdovi.org within a minute or two.

## 1. Pick a way to add it

**GitHub in the browser (works on the phone too)**
1. Open https://github.com/krysded/blog/tree/main/content/posts
2. *Add file → Create new file*
3. Name it, for example `vlany-doma.md` (see "File name = URL" below)
4. Paste the template from section 2, write the text, *Commit changes* to `main`

**Locally with Hugo**
```sh
hugo new posts/vlany-doma.md     # creates the file from the template, as a draft
hugo server -D                   # preview at http://localhost:1313 (-D shows drafts)
# remove "draft: true", then:
git add -A && git commit -m "Post: VLANy doma" && git push
```

**Through Claude**: send the text or rough notes in a chat in the "Web" project
and ask for it to be formatted and pushed.

## 2. Template

```markdown
---
title: "VLANy doma bez bolesti"
date: 2026-12-05
description: "Jak jsem doma oddělil IoT, hosty a homelab do VLAN a na čem jsem se zasekl."
tags: ["homelab", "síť"]
draft: false
---

První odstavec. Krátce řekni, o čem článek je a proč by to mělo čtenáře zajímat.

## První část

Text…
```

| Field | Required | What it does |
|---|---|---|
| `title` | yes | Heading on the page, in search results and on social cards. Specific beats clever: "Arch Linux na Surface Pro 6" rather than "Moje zkušenost". |
| `date` | yes | Publish date, `YYYY-MM-DD`. Posts are sorted by it. **A date in the future is not published** until that day (and only after the next push). |
| `description` | recommended | 1–2 sentences, about 120–160 characters. Shown by Google under the link and on Twitter/Discord cards. If missing, the start of the post is used. |
| `tags` | optional | Lowercase, short, reuse existing ones (see /tags/). Each tag gets its own page. |
| `draft` | optional | `true` = not published. Delete the line or set `false` to publish. |
| `image` | optional | Preview image for social cards, e.g. `image: "obal.jpg"` (see section 4). |
| `lastmod` | optional | Date of a significant update, if you edit an old post. |

## 3. File name = URL

`content/posts/vlany-doma.md` → `https://vratislav.svejdovi.org/2026/vlany-doma/`
(the year comes from `date`).

- Use lowercase, no diacritics, words joined with `-`: `arch-surface-pro`, not `Arch Surface Pro!.md`.
- Don't rename a published file — that changes its URL and breaks links. If you must,
  add the old address to the post: `aliases: ["/2026/stary-nazev/"]`.
- Changing the `title` is safe; it doesn't affect the URL.

## 4. Formatting (Markdown)

The post title is the page heading, so **inside the post start with `##`**, never `#`.

```markdown
## Nadpis sekce
### Podnadpis

Odstavec. **tučně**, *kurzíva*, `kód v řádku`.

- odrážka
- další

1. číslovaný
2. seznam

> Citace.

[odkaz ven](https://example.com)
[odkaz na jiný můj článek]({{< ref "vlany-doma" >}})
```

**Code blocks** – always name the language, it gets colour highlighting:

````markdown
```bash
sudo pacman -Syu
```

```yaml
services:
  web:
    image: nginx
```
````

Common languages: `bash`, `sh`, `python`, `csharp`, `sql`, `json`, `yaml`, `toml`, `xml`, `ini`, `diff`, `text`.

**Links between posts** – use `{{< ref "file-name" >}}`; Hugo checks the target exists
and the build fails if it doesn't, so links never silently break.

**Raw HTML** is disabled on purpose (cleaner, safer). Use Markdown.

## 5. Posts with images

Turn the post into a folder ("page bundle"): the text goes into `index.md`, images next to it.

```
content/posts/vlany-doma/
├── index.md        ← the post (same front matter as above)
├── obal.jpg        ← optional social card image, image: "obal.jpg"
└── schema.png
```

In the text: `![Schéma sítě s VLANami](schema.png)` – the text in `[ ]` describes the image
(for screen readers and Google), don't leave it empty.

Tips: JPG for photos, PNG for screenshots, keep files under ~300 KB (resize to max ~1600 px wide).
A social card image looks best at 1200×630 px.

On GitHub web: create `content/posts/vlany-doma/index.md` (typing `/` in the file name creates
the folder), then in that folder use *Add file → Upload files* for the images.

## 6. Before publishing – checklist

- [ ] `title` says what the post is about
- [ ] `description` filled in
- [ ] `date` is today (not in the future, unless intended)
- [ ] file name is lowercase, no diacritics
- [ ] headings start at `##`
- [ ] code blocks have a language
- [ ] images have a description in `![ ]`
- [ ] `draft: true` removed

## 7. If something goes wrong

- **The post didn't appear**: check `draft`, check that `date` isn't in the future, and look
  at the build log in Cloudflare (*Workers & Pages → blog → Deployments*).
- **The build failed**: usually broken front matter (a missing `---` or quote) or a `ref`
  to a post that doesn't exist. The Cloudflare log names the file and line.
- **Remove a post**: delete the file, or set `draft: true`.

## Other content

- Projects list: `data/projects.toml`, one `[[project]]` block each.
- About page: `content/o-mne.md`.
