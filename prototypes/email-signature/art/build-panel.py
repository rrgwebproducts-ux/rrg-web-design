"""Logo panel images: the logo baked onto the contour lines as ONE foreground image.

Why (Brenton 2026-12-09): Outlook's signature editor deletes background images, so the topo behind
the logo (a td background) never survived a paste. A normal <img> survives everywhere, classic
Outlook included. The edges fade to transparent (left: already in topo-bg-panel; top/bottom: added
here) so the image blends into the white panel when the panel is taller than it (desktop).

Inputs (rendered from source.html at 2x): topo-bg-panel(-uk).png 1240x560, logo-email-clear.png,
logo-email-uk.png. Output: logo-panel(-uk).png, 600 x 340 (shown at 300 x 170).
Run from this folder:  python build-panel.py
"""
from PIL import Image

W, H = 600, 340          # 2x of 300 x 170 (the full panel width; signature 660 wide since 2026-12-09)
FADE = 56                # 2x px of top/bottom fade


def panel(topo_file, logo_file, logo_size, out):
    topo = Image.open(topo_file).convert('RGBA')
    # Same framing the old CSS background had: right-aligned, vertically centred
    x0 = topo.width - W
    y0 = (topo.height - H) // 2
    img = topo.crop((x0, y0, x0 + W, y0 + H))
    # Top/bottom fade: scale alpha down toward the edges
    a = img.getchannel('A')
    px = a.load()
    for y in range(H):
        k = min(1.0, y / FADE, (H - 1 - y) / FADE)
        if k < 1:
            for x in range(W):
                px[x, y] = int(px[x, y] * k)
    img.putalpha(a)
    logo = Image.open(logo_file).convert('RGBA').resize(logo_size, Image.LANCZOS)
    img.alpha_composite(logo, ((W - logo_size[0]) // 2, (H - logo_size[1]) // 2))
    img.save(out, optimize=True)
    print(out, img.size)


panel('topo-bg-panel.png', 'logo-email-clear.png', (520, 114), 'logo-panel.png')      # logo shown 260 x 57
panel('topo-bg-panel-uk.png', 'logo-email-uk.png', (164, 200), 'logo-panel-uk.png')   # badge shown 82 x 100
