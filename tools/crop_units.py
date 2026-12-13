#!/usr/bin/env python3
"""从 sheet_units_monsters 中裁出独立兵种/妖兽贴图并去除深色底。

背景是近似纯色 (#1b1b1b 左右) 的暗底；从边缘泛洪去掉背景，
再按连通块外接框裁切、缩放到目标高度，输出 4 通道 PNG。
"""
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHEET = os.path.join(ROOT, "assets", "sheets", "units.jpg")
OUT = os.path.join(ROOT, "assets", "units")


def main():
    img = Image.open(SHEET).convert("RGB")
    arr = np.asarray(img).astype(np.int16)
    h, w, _ = arr.shape

    # 背景色取四角中位数
    corners = np.concatenate([
        arr[0:40, 0:40].reshape(-1, 3), arr[0:40, -40:].reshape(-1, 3),
        arr[-40:, 0:40].reshape(-1, 3), arr[-40:, -40:].reshape(-1, 3)])
    bg = np.median(corners, axis=0)
    print("bg color", bg)

    dist = np.abs(arr - bg).sum(axis=2)
    fg = dist > 46  # 前景掩码

    # 只保留足够大的连通块，避免噪点
    lab, n = ndimage.label(fg, structure=np.ones((3, 3)))
    sizes = ndimage.sum(fg, lab, range(1, n + 1))
    keep = np.zeros(n + 1, bool)
    keep[1:][sizes > 1500] = True
    fg = keep[lab]
    lab, n = ndimage.label(fg, structure=np.ones((3, 3)))
    print("components:", n)

    boxes = []
    for sl in ndimage.find_objects(lab):
        if sl is None:
            continue
        y0, y1 = sl[0].start, sl[0].stop
        x0, x1 = sl[1].start, sl[1].stop
        if (x1 - x0) < 40 or (y1 - y0) < 60:
            continue
        boxes.append([x0, y0, x1, y1])

    # 按行分组（每行 4 个兵种序列），用 y 中心聚类
    boxes.sort(key=lambda b: (b[1] + b[3]) / 2)
    rows = []
    for b in boxes:
        cy = (b[1] + b[3]) / 2
        if not rows or cy - rows[-1]["cy"] > h * 0.12:
            rows.append({"cy": cy, "items": []})
        rows[-1]["items"].append(b)
        rows[-1]["cy"] = np.mean([(x[1] + x[3]) / 2 for x in rows[-1]["items"]])

    for r in rows:
        r["items"].sort(key=lambda b: b[0])

    print("rows:", [(round(r["cy"]), len(r["items"])) for r in rows])

    os.makedirs(OUT, exist_ok=True)
    manifest = []
    for ri, r in enumerate(rows):
        for ci, b in enumerate(r["items"]):
            x0, y0, x1, y1 = b
            pad = 6
            x0, y0 = max(0, x0 - pad), max(0, y0 - pad)
            x1, y1 = min(w, x1 + pad), min(h, y1 + pad)
            crop = arr[y0:y1, x0:x1].astype(np.float32)
            cw, ch = crop.shape[1], crop.shape[0]

            # 从边缘泛洪，只删与背景足够接近的像素
            mask = np.zeros((ch, cw), bool)
            near = np.abs(crop - bg).sum(axis=2) < 60
            # BFS 从四边
            seed = np.zeros((ch, cw), bool)
            seed[0, :] = seed[-1, :] = True
            seed[:, 0] = seed[:, -1] = True
            seed &= near
            lab2, _ = ndimage.label(near | ~near)  # placeholder
            # 真正的连通：near 区域内与边缘相连的部分
            lbl, num = ndimage.label(near, structure=np.ones((3, 3)))
            border_ids = set(lbl[seed].tolist()) - {0}
            bgmask = np.isin(lbl, list(border_ids)) if border_ids else np.zeros_like(near)
            alpha = np.where(bgmask, 0, 255).astype(np.uint8)
            # 边缘柔化：alpha 按与背景距离做一档过渡
            soft = np.clip((np.abs(crop - bg).sum(axis=2) - 40) / 40, 0, 1)
            alpha = np.minimum(alpha, (soft * 255).astype(np.uint8))

            rgba = np.dstack([crop.astype(np.uint8), alpha])
            im = Image.fromarray(rgba, "RGBA")
            # 去掉完全透明的边
            bb = im.getbbox()
            if bb:
                im = im.crop(bb)
            name = f"r{ri}_c{ci:02d}.png"
            im.save(os.path.join(OUT, name))
            manifest.append({"name": name, "row": ri, "col": ci,
                             "w": im.width, "h": im.height})
            print(name, im.size)

    with open(os.path.join(OUT, "index.json"), "w") as f:
        json.dump(manifest, f, indent=1)


if __name__ == "__main__":
    main()
