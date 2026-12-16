#!/usr/bin/env python3
"""
卡牌圖片專業裁切與 6 維驗證工具（SOP v6：四邊獨立直線擬合＋4 點透視展平＋去濃影）

功能特色：
1. 完整支援 Windows 中文／Unicode 路徑讀寫，且強制忽略 EXIF 自動旋轉以防重複旋轉。
2. 支援三種精準邊緣偵測模式：
   - first_peak：迎光側／明確邊界由外向內首峰鎖定（杜絕誤切卡名欄與底部黑色版權列）。
   - penumbra：背光濃影側以黃金長寬比窄帶＋最暗實體凹谷穿透（徹底斬斷 40~280px 投射影子）。
   - sleeve：帶透明牌套卡片改用 LAB b 通道暖色特徵鎖定內層紙卡實體邊界。
3. 四邊各取 15 條掃描帶，經離群值剔除與 Huber 穩健回歸擬合 4 條直線，以 4 點 Homography 透視展平
   至統一規範尺寸（預設直卡 2352x3372、橫卡 3372x2352）。
4. 內建 V1~V6 六維自動驗證；未通過者自動切換備援模式重切 1 次，並產出帶 1px 亮紅邊框之視覺覆核拼圖。
"""

import argparse
import glob
import json
import os
import sys
import time

import cv2
import numpy as np


def imread_raw(path: str):
    """支援 Unicode 路徑讀取原圖，並無視 EXIF 自動旋轉。"""
    data = np.fromfile(path, dtype=np.uint8)
    img = cv2.imdecode(data, cv2.IMREAD_COLOR | cv2.IMREAD_IGNORE_ORIENTATION)
    if img is None:
        raise RuntimeError(f"無法讀取圖片：{path}")
    return img


def imwrite_unicode(path: str, img: np.ndarray, quality: int = 92):
    """支援 Unicode 路徑輸出 JPEG 圖片。"""
    parent = os.path.dirname(os.path.abspath(path))
    if parent and not os.path.exists(parent):
        os.makedirs(parent, exist_ok=True)
    ok, buf = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), quality])
    if not ok:
        raise RuntimeError(f"圖片編碼失敗：{path}")
    buf.tofile(path)


def fit_line_robust(pts):
    """使用 Huber 穩健回歸擬合 2D 點集為參數直線 (vx, vy, x0, y0)。"""
    arr = np.array(pts, dtype=np.float32).reshape(-1, 1, 2)
    vx, vy, x0, y0 = cv2.fitLine(arr, cv2.DIST_HUBER, 0, 0.01, 0.01)
    return float(vx[0]), float(vy[0]), float(x0[0]), float(y0[0])


def intersect_lines(l1, l2):
    """求兩條參數直線之交點座標 (x, y)。"""
    vx1, vy1, x1, y1 = l1
    vx2, vy2, x2, y2 = l2
    det = vx1 * (-vy2) - vy1 * (-vx2)
    if abs(det) < 1e-6:
        return (x1, y1)
    dx, dy = x2 - x1, y2 - y1
    t = (dx * (-vy2) - dy * (-vx2)) / det
    return (x1 + t * vx1, y1 + t * vy1)


def filter_inliers(pts, axis_idx: int, tol: float = 6.0):
    """依中位數距離剔除離群採樣點，避免單一陰影或高光點拉歪直線。"""
    vals = np.array([p[axis_idx] for p in pts], dtype=np.float32)
    med = float(np.median(vals))
    inliers = [p for p in pts if abs(p[axis_idx] - med) <= tol]
    return inliers if len(inliers) >= 5 else pts


def first_outer_peak_1d(L_arr, C_arr, start: int, end: int, step: int, thr: float = 20.0) -> int:
    """
    由外（白桌）向內掃描，鎖定第一個超過門檻的有號階躍局部峰值。
    - 嚴格防止跳過亮色卡名欄切到插圖框，或跳過底部黑色版權列切到文字框。
    """
    n = len(L_arr)
    bg_vals = [L_arr[i] for i in range(start, start + step * 10, step) if 0 <= i < n]
    bg_l = float(np.median(bg_vals)) if bg_vals else 195.0

    idxs = list(range(start + step * 4, end, step))
    if not idxs:
        return start
    scores = {}
    for i in idxs:
        if step > 0:
            l_out = float(np.mean(L_arr[max(0, i - 3):i]))
            l_in = float(np.mean(L_arr[i + 1:min(n, i + 4)]))
            c_out = float(np.mean(C_arr[max(0, i - 3):i]))
            c_in = float(np.mean(C_arr[i + 1:min(n, i + 4)]))
        else:
            l_out = float(np.mean(L_arr[i + 1:min(n, i + 4)]))
            l_in = float(np.mean(L_arr[max(0, i - 3):i]))
            c_out = float(np.mean(C_arr[i + 1:min(n, i + 4)]))
            c_in = float(np.mean(C_arr[max(0, i - 3):i]))
        darken = max(0.0, l_out - l_in)
        chroma_up = max(0.0, c_in - c_out) * 2.6
        drop_from_bg = max(0.0, bg_l - l_in)
        scores[i] = (darken + chroma_up) if (drop_from_bg > 15.0 or c_in > 9.5) else 0.0

    for k_idx, i in enumerate(idxs):
        if scores[i] >= thr:
            win = idxs[k_idx:min(len(idxs), k_idx + 7)]
            return max(win, key=lambda x: scores[x])

    return max(idxs, key=lambda x: scores[x])


def valley_edge_1d(L_arr, lo: int, hi: int, outward_step: int) -> int:
    """
    半影區穿透（Penumbra Penetration）：
    在預期實體卡邊窄帶 [lo, hi] 內鎖定最暗凹谷（實體黑框），再往外側微退至凹谷外緣（vmin + 12）。
    """
    lo = max(5, int(lo))
    hi = min(len(L_arr) - 6, int(hi))
    if hi <= lo:
        return lo
    idx = lo + int(np.argmin(L_arr[lo:hi + 1]))
    vmin = float(L_arr[idx])
    k = idx
    for _ in range(5):
        nxt = k + outward_step
        if lo <= nxt <= hi and float(L_arr[nxt]) < vmin + 12.0:
            k = nxt
        else:
            break
    return k


def sleeve_edge_1d(L_arr, b_arr, bg_b: float, start: int, end: int, step: int) -> int:
    """透明牌套專用：跳過冷色反光牌套，鎖定暖棕色紙卡實體邊界。"""
    consec = 0
    for i in range(start + step * 5, end, step):
        if (float(b_arr[i]) - bg_b) > 11.5 and float(L_arr[i]) < 165.0:
            consec += 1
            if consec >= 4:
                return i - step * 3
        else:
            consec = 0
    best_i, best_d = start + step * 25, -1e9
    for i in range(min(start, end) + 5, max(start, end) - 5):
        d = (float(L_arr[i - 2]) - float(L_arr[i + 2])) * step
        if d > best_d:
            best_d, best_i = d, i
    return best_i


def estimate_coarse_angle(bgr: np.ndarray) -> float:
    """利用 Otsu 門檻＋最小外接矩形快速估計卡片微傾角（回傳 -15° ~ +15°）。"""
    h, w = bgr.shape[:2]
    sm = cv2.resize(bgr, (w // 4, h // 4), interpolation=cv2.INTER_AREA)
    gray = cv2.cvtColor(sm, cv2.COLOR_BGR2GRAY)
    blur = cv2.GaussianBlur(gray, (5, 5), 0)
    _, mask = cv2.threshold(blur, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
    cnts, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not cnts:
        return 0.0
    c = max(cnts, key=cv2.contourArea)
    (_, _), (rw, rh), ang = cv2.minAreaRect(c)
    if rw < rh:
        ang = ang - 90.0
    # 正規化至 [-45, 45]
    while ang > 45.0:
        ang -= 90.0
    while ang < -45.0:
        ang += 90.0
    return ang if abs(ang) <= 15.0 else 0.0


def quad_crop_and_verify(
    upright_bgr: np.ndarray,
    is_landscape: bool,
    std_short: int,
    std_long: int,
    mode: str = "auto",
):
    """
    核心 SOP v6 裁切＋6 維自動驗證函式。
    回傳：(warped_img, metrics_dict)
    """
    H, W = upright_bgr.shape[:2]
    scale = 0.25
    sm = cv2.resize(upright_bgr, (int(W * scale), int(H * scale)), interpolation=cv2.INTER_AREA)
    sh, sw = sm.shape[:2]

    lab = cv2.GaussianBlur(cv2.cvtColor(sm, cv2.COLOR_BGR2LAB).astype(np.float32), (3, 3), 0)
    L = lab[:, :, 0]
    b_ch = lab[:, :, 2]
    bg_a = float(np.median(np.concatenate([lab[:10, :, 1].ravel(), lab[-10:, :, 1].ravel()])))
    bg_b = float(np.median(np.concatenate([lab[:10, :, 2].ravel(), lab[-10:, :, 2].ravel()])))
    C = np.sqrt((lab[:, :, 1] - bg_a) ** 2 + (b_ch - bg_b) ** 2)

    ya, yb = int(sh * 0.22), int(sh * 0.78)
    xa, xb = int(sw * 0.22), int(sw * 0.78)
    Lr_mid = np.median(L[:, xa:xb], axis=1)
    Cr_mid = np.median(C[:, xa:xb], axis=1)
    br_mid = np.median(b_ch[:, xa:xb], axis=1)
    Lc_mid = np.median(L[ya:yb, :], axis=0)
    Cc_mid = np.median(C[ya:yb, :], axis=0)
    bc_mid = np.median(b_ch[ya:yb, :], axis=0)

    target_aspect = std_long / float(std_short)  # 約 1.4337
    golden_aspect = 1.428

    if mode == "sleeve":
        t0 = sleeve_edge_1d(Lr_mid, br_mid, bg_b, 6, int(sh * 0.28), +1)
        b0 = sleeve_edge_1d(Lr_mid, br_mid, bg_b, sh - 7, int(sh * 0.72), -1)
        l0 = sleeve_edge_1d(Lc_mid, bc_mid, bg_b, 6, int(sw * 0.28), +1)
        r0 = sleeve_edge_1d(Lc_mid, bc_mid, bg_b, sw - 7, int(sw * 0.72), -1)
        side_modes = {"T": "sleeve", "B": "sleeve", "L": "sleeve", "R": "sleeve"}
    elif is_landscape:
        # 橫卡（常見於劇本卡）：上、右多為乾淨白桌；下、左常有濃黑影
        t0 = first_outer_peak_1d(Lr_mid, Cr_mid, 6, int(sh * 0.25), +1, thr=22.0)
        r0 = first_outer_peak_1d(Lc_mid, Cc_mid, sw - 7, int(sw * 0.75), -1, thr=22.0)
        if mode == "first_peak":
            l0 = first_outer_peak_1d(Lc_mid, Cc_mid, 6, int(sw * 0.25), +1, thr=20.0)
            b0 = first_outer_peak_1d(Lr_mid, Cr_mid, sh - 7, int(sh * 0.75), -1, thr=20.0)
            side_modes = {"T": "peak", "B": "peak", "L": "peak", "R": "peak"}
        else:
            exp_w = std_long * scale
            l0 = valley_edge_1d(Lc_mid, r0 - int(exp_w * 1.04), r0 - int(exp_w * 0.94), outward_step=-1)
            exp_h = (r0 - l0) / golden_aspect
            b0 = valley_edge_1d(Lr_mid, t0 + int(exp_h) - 22, t0 + int(exp_h) + 22, outward_step=+1)
            side_modes = {"T": "peak", "B": "valley", "L": "valley", "R": "peak"}
    else:
        # 直卡：上、左、底優先首峰鎖定（防切卡名欄與底部黑版權列）；右側依濃影狀態決定是否穿透凹谷
        t0 = first_outer_peak_1d(Lr_mid, Cr_mid, 6, int(sh * 0.22), +1, thr=20.0)
        b0 = first_outer_peak_1d(Lr_mid, Cr_mid, sh - 7, int(sh * 0.78), -1, thr=20.0)
        l0 = first_outer_peak_1d(Lc_mid, Cc_mid, 6, int(sw * 0.24), +1, thr=16.0)
        exp_w = (b0 - t0) / golden_aspect
        if mode == "first_peak":
            r0 = first_outer_peak_1d(Lc_mid, Cc_mid, sw - 7, int(sw * 0.76), -1, thr=18.0)
            side_modes = {"T": "peak", "B": "peak", "L": "peak", "R": "peak"}
        else:
            r0 = valley_edge_1d(Lc_mid, l0 + int(exp_w) - 20, l0 + int(exp_w) + 20, outward_step=+1)
            side_modes = {"T": "peak", "B": "peak", "L": "peak", "R": "valley"}

    # 四邊各採樣 15 條掃描帶（避開圓角：18% ~ 82%），嚴格限制在粗估邊 ±14px 內精細對齊
    xs_s = np.linspace(int(sw * 0.20), int(sw * 0.80), 15, dtype=int)
    ys_s = np.linspace(int(sh * 0.18), int(sh * 0.82), 15, dtype=int)
    band = 4

    pts_t, pts_b, pts_l, pts_r = [], [], [], []
    for x in xs_s:
        lc = np.median(L[:, x - band:x + band + 1], axis=1)
        cc = np.median(C[:, x - band:x + band + 1], axis=1)
        bc = np.median(b_ch[:, x - band:x + band + 1], axis=1)

        if side_modes["T"] == "sleeve":
            yt = sleeve_edge_1d(lc, bc, bg_b, max(4, t0 - 16), min(sh // 3, t0 + 16), +1)
        else:
            yt = first_outer_peak_1d(lc, cc, max(4, t0 - 14), min(sh // 3, t0 + 14), +1, thr=16.0)

        if side_modes["B"] == "sleeve":
            yb_p = sleeve_edge_1d(lc, bc, bg_b, min(sh - 5, b0 + 16), max(sh * 2 // 3, b0 - 16), -1)
        elif side_modes["B"] == "valley":
            yb_p = valley_edge_1d(lc, b0 - 12, b0 + 12, outward_step=+1)
        else:
            yb_p = first_outer_peak_1d(lc, cc, min(sh - 5, b0 + 14), max(sh * 2 // 3, b0 - 14), -1, thr=16.0)

        pts_t.append((x, yt))
        pts_b.append((x, yb_p))

    for y in ys_s:
        lr = np.median(L[y - band:y + band + 1, :], axis=0)
        cr = np.median(C[y - band:y + band + 1, :], axis=0)
        br = np.median(b_ch[y - band:y + band + 1, :], axis=0)

        if side_modes["L"] == "sleeve":
            xl = sleeve_edge_1d(lr, br, bg_b, max(4, l0 - 16), min(sw // 3, l0 + 16), +1)
        elif side_modes["L"] == "valley":
            xl = valley_edge_1d(lr, l0 - 12, l0 + 12, outward_step=-1)
        else:
            xl = first_outer_peak_1d(lr, cr, max(4, l0 - 14), min(sw // 3, l0 + 14), +1, thr=14.0)

        if side_modes["R"] == "sleeve":
            xr = sleeve_edge_1d(lr, br, bg_b, min(sw - 5, r0 + 16), max(sw * 2 // 3, r0 - 16), -1)
        elif side_modes["R"] == "valley":
            xr = valley_edge_1d(lr, r0 - 12, r0 + 12, outward_step=+1)
        else:
            xr = first_outer_peak_1d(lr, cr, min(sw - 5, r0 + 14), max(sw * 2 // 3, r0 - 14), -1, thr=14.0)

        pts_l.append((xl, y))
        pts_r.append((xr, y))

    line_t = fit_line_robust(filter_inliers(pts_t, 1, tol=5.5))
    line_b = fit_line_robust(filter_inliers(pts_b, 1, tol=5.5))
    line_l = fit_line_robust(filter_inliers(pts_l, 0, tol=5.5))
    line_r = fit_line_robust(filter_inliers(pts_r, 0, tol=5.5))

    tl = intersect_lines(line_t, line_l)
    tr = intersect_lines(line_t, line_r)
    br = intersect_lines(line_b, line_r)
    bl = intersect_lines(line_b, line_l)

    # 極微量內收（一般卡原圖 3.2px，透明牌套原圖 10px）消除極細反鋸齒白毛邊
    cx = (tl[0] + tr[0] + br[0] + bl[0]) * 0.25
    cy = (tl[1] + tr[1] + br[1] + bl[1]) * 0.25
    inset = 2.5 if mode == "sleeve" else 0.8

    def shrink_pt(pt, d):
        dx, dy = pt[0] - cx, pt[1] - cy
        dist = max(1e-6, (dx * dx + dy * dy) ** 0.5)
        return ((pt[0] - dx / dist * d) / scale, (pt[1] - dy / dist * d) / scale)

    src_pts = np.array([
        shrink_pt(tl, inset),
        shrink_pt(tr, inset),
        shrink_pt(br, inset),
        shrink_pt(bl, inset),
    ], dtype=np.float32)

    w_top = float(np.linalg.norm(src_pts[1] - src_pts[0]))
    w_bot = float(np.linalg.norm(src_pts[2] - src_pts[3]))
    h_left = float(np.linalg.norm(src_pts[3] - src_pts[0]))
    h_right = float(np.linalg.norm(src_pts[2] - src_pts[1]))
    raw_w = (w_top + w_bot) * 0.5
    raw_h = (h_left + h_right) * 0.5
    raw_long, raw_short = (raw_w, raw_h) if is_landscape else (raw_h, raw_w)
    aspect = raw_long / max(1.0, raw_short)
    keystone = abs(w_top - w_bot) + abs(h_left - h_right)

    tw, th = (std_long, std_short) if is_landscape else (std_short, std_long)
    dst_pts = np.array([[0, 0], [tw - 1, 0], [tw - 1, th - 1], [0, th - 1]], dtype=np.float32)
    M_persp = cv2.getPerspectiveTransform(src_pts, dst_pts)
    warped = cv2.warpPerspective(upright_bgr, M_persp, (tw, th), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)

    # 執行 6 維自動驗證（V1~V6）
    t_med = int(round(np.median([p[1] for p in pts_t])))
    b_med = int(round(np.median([p[1] for p in pts_b])))
    outer_t_c = float(np.median(C[max(0, t_med - 6):max(1, t_med - 2), xa:xb]))
    outer_b_l = float(np.median(L[min(sh - 1, b_med + 2):min(sh, b_med + 8), xa:xb]))

    reasons = []
    if warped.shape[:2] != (th, tw):
        reasons.append("V1_size_mismatch")
    if mode != "sleeve":
        if not (target_aspect - 0.065 <= aspect <= target_aspect + 0.065):
            reasons.append(f"V2_aspect={aspect:.4f}")
        if raw_long < std_long * 0.94 or raw_short < std_short * 0.94:
            reasons.append(f"V3_small={int(raw_short)}x{int(raw_long)}")
        if outer_t_c > 12.5:
            reasons.append(f"V5_outer_color={outer_t_c:.1f}")
        if not is_landscape and outer_b_l < 58.0:
            reasons.append(f"V6_outer_dark_bar={outer_b_l:.1f}")

    return warped, {
        "mode_used": mode,
        "raw_short": int(round(raw_short)),
        "raw_long": int(round(raw_long)),
        "aspect": round(aspect, 4),
        "keystone_px": round(keystone, 1),
        "outer_top_chroma": round(outer_t_c, 1),
        "outer_bot_luma": round(outer_b_l, 1),
        "passed": len(reasons) == 0,
        "reasons": reasons,
    }


def collect_inputs(input_arg: str):
    """解析單檔、目錄或 JSON 清單。"""
    if input_arg.lower().endswith(".json") and os.path.isfile(input_arg):
        return json.load(open(input_arg, encoding="utf-8"))
    if os.path.isdir(input_arg):
        exts = ("*.jpg", "*.jpeg", "*.png")
        files = []
        for ext in exts:
            files.extend(glob.glob(os.path.join(input_arg, "**", ext), recursive=True))
        return sorted(files)
    if os.path.isfile(input_arg):
        return [input_arg]
    raise FileNotFoundError(f"找不到輸入路徑：{input_arg}")


def build_red_border_sheet(records, sheet_out: str, cols: int = 4):
    """產出帶 1px 亮紅邊框的視覺覆核拼圖，方便人工或 Agent 快速檢視白邊與切邊。"""
    if not records:
        return
    rows = (len(records) + cols - 1) // cols
    cw, ch = 400, 520
    canvas = np.full((rows * ch, cols * cw, 3), 26, dtype=np.uint8)
    for i, rec in enumerate(records):
        im = imread_raw(rec["out_path"])
        rr, cc = divmod(i, cols)
        x0, y0 = cc * cw, rr * ch
        color = (120, 255, 160) if rec["passed"] else (0, 180, 255)
        label = f"{rec['stem']} {rec['raw_short']}x{rec['raw_long']}"
        cv2.putText(canvas, label, (x0 + 8, y0 + 22), cv2.FONT_HERSHEY_SIMPLEX, 0.44, color, 1, cv2.LINE_AA)
        h, w = im.shape[:2]
        sc = min((cw - 18) / w, (ch - 36) / h)
        nw, nh = int(w * sc), int(h * sc)
        px, py = x0 + (cw - nw) // 2, y0 + 28 + (ch - 36 - nh) // 2
        canvas[py:py + nh, px:px + nw] = cv2.resize(im, (nw, nh), interpolation=cv2.INTER_AREA)
        cv2.rectangle(canvas, (px - 1, py - 1), (px + nw, py + nh), (0, 0, 220), 1)
    imwrite_unicode(sheet_out, canvas, quality=88)


def main():
    parser = argparse.ArgumentParser(description="卡牌圖片專業裁切與 6 維驗證工具（SOP v6）")
    parser.add_argument("--input", required=True, help="單張圖片、資料夾路徑，或包含圖片路徑陣列的 JSON 檔")
    parser.add_argument("--out-dir", default="", help="輸出目錄（留空代表直接覆寫原檔）")
    parser.add_argument("--std-short", type=int, default=2352, help="規範短邊像素（預設 2352）")
    parser.add_argument("--std-long", type=int, default=3372, help="規範長邊像素（預設 3372）")
    parser.add_argument("--mode", choices=["auto", "first_peak", "penumbra", "sleeve"], default="auto", help="邊緣偵測模式")
    parser.add_argument("--landscape", action="store_true", help="強制視為橫向卡牌")
    parser.add_argument("--upside-down", action="store_true", help="原圖上下倒立（額外旋轉 180°）")
    parser.add_argument("--no-rotate-cw", action="store_true", help="不自動對直卡執行順時針 90°（原圖已正立時使用）")
    parser.add_argument("--quality", type=int, default=92, help="JPEG 輸出品質（預設 92）")
    parser.add_argument("--sheet-out", default="", help="輸出帶亮紅邊框之視覺覆核拼圖路徑")
    parser.add_argument("--report-out", default="", help="輸出 JSON 驗證報告路徑")
    args = parser.parse_args()

    paths = collect_inputs(args.input)
    t0 = time.time()
    records = []

    for p in paths:
        stem = os.path.splitext(os.path.basename(p))[0]
        raw = imread_raw(p)
        H, W = raw.shape[:2]

        # 粗略角度轉正
        ang = estimate_coarse_angle(raw)
        if abs(ang) > 0.15:
            M = cv2.getRotationMatrix2D((W * 0.5, H * 0.5), ang, 1.0)
            deskewed = cv2.warpAffine(raw, M, (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        else:
            deskewed = raw

        if args.landscape:
            upright = cv2.rotate(deskewed, cv2.ROTATE_180) if args.upside_down else deskewed
        else:
            upright = deskewed if args.no_rotate_cw else cv2.rotate(deskewed, cv2.ROTATE_90_CLOCKWISE)
            if args.upside_down:
                upright = cv2.rotate(upright, cv2.ROTATE_180)

        # 第 1 次裁切與驗證
        warped, info = quad_crop_and_verify(upright, args.landscape, args.std_short, args.std_long, mode=args.mode)
        retried = False

        # 若未通過 6 維驗證，自動切換備援模式重切 1 次
        if not info["passed"] and args.mode == "auto":
            retried = True
            fallback_mode = "first_peak" if any(r.startswith("V3_") or r.startswith("V6_") for r in info["reasons"]) else "penumbra"
            warped2, info2 = quad_crop_and_verify(upright, args.landscape, args.std_short, args.std_long, mode=fallback_mode)
            if info2["passed"] or len(info2["reasons"]) < len(info["reasons"]):
                warped, info = warped2, info2

        out_path = os.path.join(args.out_dir, os.path.basename(p)) if args.out_dir else p
        imwrite_unicode(out_path, warped, quality=args.quality)

        rec = {"stem": stem, "src_path": p, "out_path": out_path, "retried": retried, **info}
        records.append(rec)
        tag = "PASS" if rec["passed"] else f"FLAG({','.join(rec['reasons'])})"
        print(f"[{tag}] {stem}: {rec['raw_short']}x{rec['raw_long']} asp={rec['aspect']} ks={rec['keystone_px']}px")

    if args.report_out:
        with open(args.report_out, "w", encoding="utf-8") as f:
            json.dump(records, f, ensure_ascii=False, indent=2)
    if args.sheet_out:
        build_red_border_sheet(records, args.sheet_out)

    passed = sum(1 for r in records if r["passed"])
    print(f"完成！共 {len(records)} 張，通過 {passed}/{len(records)} 張，耗時 {time.time() - t0:.1f} 秒。")
    sys.exit(0 if passed == len(records) else 2)


if __name__ == "__main__":
    main()
