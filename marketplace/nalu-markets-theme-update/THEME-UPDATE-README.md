# Nalu Markets — Theme update

Source: published Nalu Markets revision 46f4045927aa8ab8332ea530a5341b87928599fa.

This bundle covers the complete recent theme changes, including Christmas, Halloween, Easter, New Year, Valentine's, Merrie Monarch, Hawaiʻi · Mahina, the full-page wallpaper, and lunar-phase header. It is a replacement-file update, not a complete standalone application. It assumes the existing Nalu Markets repository already has the earlier charting/history updates (baseline f120634 or a compatible later version).

## Install

1. Back up your local GitHub checkout or commit existing changes.
2. Extract the ZIP at the root of your existing Nalu Markets repository, preserving the web/, worker/, scripts/ paths. Replace the changed files and upload the six new .webp images.
3. If copying by hand, use the companion copy-paste Markdown document for the five editable source files. The images are binary assets; upload the actual .webp files from this ZIP, not text.
4. worker/index.js is generated from the web files and backend sources. It is included here for convenience. Regenerate it from the repository root with:
   
   node scripts/embed.mjs
   npm test
   npm run build
   npm run validate

5. Review git diff and commit the files. The ZIP does not change your hosting settings, database, alerts, or credentials.

If using GitHub Pages only: the frontend can be served as static files but the /api/* cloud archive and monitoring endpoints require the existing Worker server and storage bindings. GitHub Pages does not execute the Worker.

## Changed and new files

- REPLACE: scripts/embed.mjs
- REPLACE: web/app.js
- NEW: web/christmas-emblem.webp
- NEW: web/easter-emblem.webp
- NEW: web/halloween-emblem.webp
- NEW: web/hawaiian-islands.webp
- REPLACE: web/index.html
- NEW: web/merrie-monarch.webp
- NEW: web/polynesian-motifs.webp
- REPLACE: web/style.css
- REPLACE: worker/index.js (generated; do not hand-edit)
- REPLACE: worker/router.js
