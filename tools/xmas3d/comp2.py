import sys, numpy as np
from PIL import Image, ImageFilter
root, out = sys.argv[1], sys.argv[2]
def load(n): return Image.open(f'{root}/{n}.png')
def glowof(n):
    g = load(n).convert('RGB'); W = g.width
    bl = lambda r: np.asarray(g.filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255
    return bl(W * 0.004) * 1.6 + bl(W * 0.012) * 1.3 + bl(W * 0.035) * 0.9
def rgba(rgb_premult, a):
    a = np.clip(a, 0, 1); c = np.where(a > 1e-4, np.clip(rgb_premult / np.maximum(a, 1e-4), 0, 1), 0)
    return Image.fromarray((np.concatenate([c, a], 2) * 255).round().astype(np.uint8), 'RGBA')
def light_layer(g):
    g = np.clip(g, 0, 1); return rgba(g, g.max(axis=2, keepdims=True))
def finish(img, bb, w):
    img = img.crop(bb); return img.resize((w, round(img.height * w / img.width)), Image.LANCZOS)
for what, w in (('tree', 600), ('snowman', 480)):
    b = np.asarray(load(f'{what}-beauty').convert('RGBA')).astype(np.float32) / 255
    a = b[..., 3:4].copy()
    # the ground shadow is cut by the frame edge: fade shadow-only pixels toward left/right edges
    Hh, Ww = a.shape[:2]; x = np.arange(Ww)[None, :, None]
    edge = np.clip(np.minimum(x, Ww - 1 - x) / (0.16 * Ww), 0, 1)
    c = b[..., :3]; lum = c.mean(axis=2, keepdims=True)
    shadowy = (a < 0.7) & (lum < 0.4) & (c[..., 2:3] >= c[..., 0:1])
    a = np.where(shadowy, a * edge, a)
    rgb = b[..., :3] * a
    full = glowof(f'{what}-glow')
    layers = []
    if what == 'tree':
        ga, gb = glowof('tree-glowa'), glowof('tree-glowb')
        full = full - 0.5 * (ga + gb)          # bulbs at half strength in the still image
        layers = [('tree-lights-a', ga * 0.85), ('tree-lights-b', gb * 0.85)]
    rgb = np.clip(rgb + full, 0, 1); na = np.maximum(a, np.clip(full.max(axis=2, keepdims=True), 0, 1))
    base = rgba(rgb, na)
    bb = base.getchannel('A').point(lambda v: 255 if v > 6 else 0).getbbox()
    base = finish(base, bb, w); base.save(f'{out}/{what}.webp', quality=86, method=6)
    print(what, base.size)
    for name, g in layers:
        finish(light_layer(g), bb, w).save(f'{out}/{name}.webp', quality=80, method=6)
