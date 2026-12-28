"""Logo LASTOMBÉ de l'accueil et icône de l'app, tirés de l'image fournie par ben (non gardée dans le dépôt).

Le fond sombre devient transparent : le blason reste plein, fumée et étincelles gardent juste leur lumière.
Usage : python3 tools/logo.py image.jpeg  (numpy, scipy et Pillow)
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

RACINE = Path(__file__).parent.parent
src = Image.open(sys.argv[1]).convert('RGB')            # 2688 x 1512
a = np.asarray(src).astype('f4')
fond = np.array([30, 32, 36], 'f4')

# Lumière ajoutée au fond : l'opacité la plus faible qui redonne la couleur de l'image.
lueur = np.clip((a - fond) / (255 - fond), 0, 1).max(2)
lueur = np.clip((lueur - .1) / .9, 0, 1)
# Blason : tout ce qui est net, refermé et rempli. La fumée est floue, elle n'en fait pas partie.
gris = a.mean(2)
net = nd.gaussian_gradient_magnitude(gris, 1.2) > 9
plein = nd.binary_fill_holes(nd.binary_closing(np.pad(net, 30), iterations=7))[30:-30, 30:-30]
plein = nd.binary_opening(plein, iterations=4)
# Creux sombres que le contour ne ferme pas : pointe de l'écu, gantelets, poing de gauche (coordonnées de l'image).
for poly in ([(830, 960), (1344, 985), (1860, 960), (1850, 1080), (840, 1080)], [(1125, 1150), (1580, 1150), (1580, 1240), (1344, 1375), (1125, 1240)],
             [(985, 1150), (1120, 1120), (1160, 1160), (1085, 1310), (965, 1270)], [(1660, 1180), (1740, 1150), (1800, 1270), (1720, 1310)]):
    m = Image.new('1', src.size); ImageDraw.Draw(m).polygon(poly, fill=1); plein |= np.asarray(m) & (gris < 200)
n, k = nd.label(plein); tailles = nd.sum(plein, n, range(1, k + 1))
plein = np.isin(n, 1 + np.flatnonzero(tailles > 500))
bord = nd.gaussian_filter(nd.binary_erosion(plein, iterations=2).astype('f4'), 1.2)
alpha = np.maximum(bord, lueur)
coul = np.where(alpha[..., None] > .004, fond + (a - fond) / np.maximum(alpha, .004)[..., None], 0)
coul = a * bord[..., None] + np.clip(coul, 0, 255) * (1 - bord[..., None])
# Fondu vers les quatre bords du cadrage, pour ne couper aucune fumée net.
x0, y0, x1, y1 = 250, 130, 2438, 1410
h, w = alpha.shape; yy, xx = np.mgrid[0:h, 0:w]
alpha = alpha * np.clip(np.minimum.reduce([xx - x0, x1 - xx, yy - y0, y1 - yy]) / 50, 0, 1)
rgba = Image.fromarray(np.dstack([coul, alpha * 255]).round().astype('u1'), 'RGBA').crop((x0, y0, x1, y1))
for large in (720, 1200):
    rgba.resize((large, round(large * rgba.height / rgba.width)), Image.LANCZOS).save(RACINE / f'src/client/fantasy/logo-{large}.webp', quality=80, alpha_quality=70, method=6)

# Icône : le heaume sonné et ses étoiles, détourés, lisibles même en tout petit. Tout tient dans le cercle sûr d'Android.
HEAUME = [(78, 137), (92, 118), (110, 105), (130, 95), (162, 90), (196, 81), (202, 90), (209, 107), (222, 121), (234, 141), (241, 170), (240, 195), (238, 213), (226, 240), (218, 262),
          (219, 275), (222, 281), (220, 290), (190, 298), (165, 304), (125, 303), (98, 301), (103, 285), (75, 262), (56, 288), (45, 274), (34, 250), (30, 232), (38, 224), (60, 185), (61, 174), (66, 153)]
X, Y, C = 1680 - 34, 310 - 10, 356                       # cadre de l'icône dans l'image
m = Image.new('L', (C * 4, C * 4)); ImageDraw.Draw(m).polygon([((x + 34) * 4, (y + 10) * 4) for x, y in HEAUME], fill=255)
masque = np.asarray(m.resize((C, C), Image.LANCZOS)).astype('f4') / 255
vue = a[Y:Y + C, X:X + C]
jaune = (vue[..., 0] > 215) & (vue[..., 1] > 150) & (vue[..., 2] < 170); jaune[118:] = False; jaune[:, :100] = False
n, k = nd.label(jaune); jaune = np.isin(n, 1 + np.flatnonzero(nd.sum(jaune, n, range(1, k + 1)) > 25))
masque = np.maximum(masque, nd.gaussian_filter(nd.binary_dilation(jaune, iterations=2).astype('f4'), .7))[..., None]
yy, xx = np.mgrid[0:C, 0:C]; d = np.clip(np.hypot(xx - C / 2, yy - C / 2) / (C * .7), 0, 1)[..., None]
ic = Image.fromarray((vue * masque + (np.array([150, 62, 30]) * (1 - d) + np.array([38, 16, 14]) * d) * (1 - masque)).round().astype('u1'))
for t in (192, 512):
    ic.resize((t, t), Image.LANCZOS).quantize(128).save(RACINE / f'public/icon-{t}.png', optimize=True)
