# Bundled caption fonts

These original upstream font files are licensed under SIL OFL 1.1. Each font's copyright notice and full license are included alongside it. They may be used commercially and bundled with this application under those terms; they must not be sold on their own. Observe upstream reserved font names when modifying fonts.

| UI label | File | Official source |
| --- | --- | --- |
| 思源黑体 | SourceHanSansCN-VF.woff2 | https://github.com/adobe-fonts/source-han-sans/tree/a4f7cf94edfb9d7ffbdfc4841de276358bd7e0f2 |
| 思源宋体 | SourceHanSerifCN-VF.woff2 | https://github.com/adobe-fonts/source-han-serif/tree/7889f11bf31170b5d092a083b357c8c8130f89e0 |
| 霞鹜文楷 | LXGWWenKai-Medium.ttf | https://github.com/lxgw/LxgwWenKai/releases/tag/v1.530 |
| 得意黑 | SmileySans-Oblique.woff2 | https://github.com/atelier-anchor/smiley-sans/releases/tag/v2.0.1 |

`sources.json` records download URLs, byte counts and SHA-256 checksums. Smiley Sans was extracted unmodified from the official release ZIP. Source Han font filenames were shortened without changing file contents. Source Han fonts support variable weights; WenKai Medium and Smiley Sans are single faces. The selected font applies only to captions; title and cover typography are independent.

Files are served locally from `public/fonts/captions/`. Offline jobs copy the selected font to the same relative path in their render publicDir. Keep this directory in deployment artifacts; do not depend on installed operating-system fonts or a font CDN.
