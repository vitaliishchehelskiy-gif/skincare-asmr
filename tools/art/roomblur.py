import cv2, numpy as np, os; from PIL import Image
a = np.array(Image.open('spr/_room.png').convert('RGB')).astype(np.float32) / 255; a = cv2.resize(a, (1280, 800), interpolation=cv2.INTER_CUBIC).clip(0, 1)
yy, xx = np.mgrid[:800, :1280].astype(np.float32); d = np.hypot(xx - 640, yy - 258 / 600 * 800); m = np.clip((130 / 960 * 1280 - 1 - d) / 2, 0, 1)[..., None]   # the glass: soft reflection of a bright room
t = np.clip(((xx - 640) * .5 + (yy - 344)) / 330 + .5, 0, 1)[..., None]; c = np.array([255, 243, 244]) / 255 * (1 - t) + np.array([226, 200, 222]) / 255 * t; u = (xx - 640) * .82 + (yy - 344) * .57; c = c + (np.exp(-((u + 40) / 26) ** 2) * .10 + np.exp(-((u - 12) / 9) ** 2) * .07)[..., None]; a = a * (1 - m) + np.clip(c, 0, 1) * m
l = a ** 2.2; l += np.clip(l.max(2, keepdims=True) - .985, 0, 1) * 160 * l  # bright bulbs bloom like through a lens
r = 9; y, x = np.mgrid[-r:r + 1, -r:r + 1]; k = np.clip(r + .5 - np.hypot(x, y), 0, 1).astype(np.float32); k /= k.sum(); b = cv2.filter2D(cv2.copyMakeBorder(l, 20, 20, 20, 20, cv2.BORDER_REPLICATE), -1, k)[20:-20, 20:-20]; b = cv2.GaussianBlur(b, (0, 0), 1.6); b = np.clip(b, 0, 1) ** (1 / 2.2)
Image.fromarray((b * 255 + .5).astype(np.uint8)).save('spr/bg/room.webp', 'WEBP', quality=82, method=6); print(os.path.getsize('spr/bg/room.webp'))
