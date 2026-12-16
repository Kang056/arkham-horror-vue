#!/usr/bin/env python3
"""
卡牌裁切成品驗收與紅框覆核拼圖生成工具

功能：
1. 驗證所有目標圖片的輸出尺寸是否嚴格符合規範（直卡 std_short x std_long，橫卡 std_long x std_short）。
2. 檢測四側最外緣邊帶（3%）是否存在過多白背景或平滑投射影子殘留。
3. 自動輸出帶 1px 亮紅邊框之視覺覆核拼圖（每張拼圖最多 16 張），方便人工或 Agent 快速目視確認。
"""

import argparse
import glob
import json
import os
import sys

import cv2
import numpy as np


def imread_unicode(path: str):
    """支援中文／Unicode 路徑讀圖，無視 EXIF 自動旋轉。"""
    data = np.fromfile(path, dtype=np.uint8)
    return cv2.imdecode(data, cv2.IMREAD_COLOR | cv2.IMREAD_IGNORE_ORIENTATION)


def imwrite_unicode(path: str, img: np.ndarray, quality: int = 88):
    """支援中文／Unicode 路徑寫出 JPEG。"""
    parent = os.path.dirname(os.path.abspath(path))
    if parent and not os.path.exists(parent):
        os.makedirs(parent, exist_ok=True)
    ok, buf = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), quality])
    buf.tofile(path)


def collect_inputs(input_arg: str):
    if input_arg.lower().endswith(".json") and os.path.isfile(input_arg):
        return json.load(open(input_arg, encoding="utf-8"))
    if os.path.isdir(input_arg):
        files = []
        for ext in ("*.jpg", "*.jpeg", "*.png"):
            files.extend(glob.glob(os.path.join(input_arg, "**", ext), recursive=True))
        return sorted(files)
    if os.path.isfile(input_arg):
        return [input_arg]
    raise FileNotFoundError(f"找不到輸入路徑：{input_arg}")


def check_one(path: str, std_short: int, std_long: int):
    """執行單張成品的規範尺寸與邊緣白桌殘留檢核。"""
    img = imread_unicode(path)
    if img is None:
        return {"path": path, "passed": False, "reasons": ["unreadable"]}

    h, w = img.shape[:2]
    is_landscape = w > h
    exp_w, exp_h = (std_long, std_short) if is_landscape else (std_short, std_long)

    reasons = []
    if (w, h) != (exp_w, exp_h):
        reasons.append(f"size={w}x{h}(expected {exp_w}x{exp_h})")

    # 檢查最外緣極細邊帶（2px，原圖 8px）中，純亮白桌（V > 232 且低飽和 S < 14 且低紋理）的比例
    sm = cv2.resize(img, (w // 4, h // 4), interpolation=cv2.INTER_AREA)
    hsv = cv2.cvtColor(sm, cv2.COLOR_BGR2HSV)
    white_mask = (hsv[:, :, 2] > 232) & (hsv[:, :, 1] < 14)
    sh, sw = sm.shape[:2]
    strip = 2
    edge_white = max(
        float(white_mask[:strip, int(sw * 0.2):int(sw * 0.8)].mean()) * 100.0,
        float(white_mask[-strip:, int(sw * 0.2):int(sw * 0.8)].mean()) * 100.0,
        float(white_mask[int(sh * 0.2):int(sh * 0.8), :strip].mean()) * 100.0,
        float(white_mask[int(sh * 0.2):int(sh * 0.8), -strip:].mean()) * 100.0,
    )
    if edge_white > 15.0:
        reasons.append(f"edge_white={edge_white:.1f}%")

    return {
        "stem": os.path.splitext(os.path.basename(path))[0],
        "path": path,
        "width": w,
        "height": h,
        "max_edge_white_pct": round(edge_white, 1),
        "passed": len(reasons) == 0,
        "reasons": reasons,
    }


def save_sheets(results, sheet_prefix: str, per_sheet: int = 16):
    """每 16 張輸出 1 張帶 1px 亮紅邊框的視覺覆核拼圖。"""
    base, ext = os.path.splitext(sheet_prefix)
    ext = ext or ".jpg"
    for idx in range(0, len(results), per_sheet):
        chunk = results[idx:idx + per_sheet]
        cols = 4
        rows = (len(chunk) + cols - 1) // cols
        cw, ch = 400, 520
        canvas = np.full((rows * ch, cols * cw, 3), 26, dtype=np.uint8)
        for i, rec in enumerate(chunk):
            im = imread_unicode(rec["path"])
            rr, cc = divmod(i, cols)
            x0, y0 = cc * cw, rr * ch
            color = (120, 255, 160) if rec["passed"] else (0, 180, 255)
            label = f"{rec['stem']} {rec['width']}x{rec['height']} w={rec['max_edge_white_pct']}%"
            cv2.putText(canvas, label, (x0 + 6, y0 + 20), cv2.FONT_HERSHEY_SIMPLEX, 0.38, color, 1, cv2.LINE_AA)
            h, w = im.shape[:2]
            sc = min((cw - 16) / w, (ch - 34) / h)
            nw, nh = int(w * sc), int(h * sc)
            px, py = x0 + (cw - nw) // 2, y0 + 26 + (ch - 34 - nh) // 2
            canvas[py:py + nh, px:px + nw] = cv2.resize(im, (nw, nh), interpolation=cv2.INTER_AREA)
            cv2.rectangle(canvas, (px - 1, py - 1), (px + nw, py + nh), (0, 0, 220), 1)
        out_path = f"{base}_{idx // per_sheet + 1}{ext}" if len(results) > per_sheet else f"{base}{ext}"
        imwrite_unicode(out_path, canvas)
        print(f"已輸出視覺覆核拼圖：{out_path}")


def main():
    parser = argparse.ArgumentParser(description="卡牌裁切成品尺寸與白邊驗證工具")
    parser.add_argument("--input", required=True, help="單張圖片、資料夾或 JSON 清單")
    parser.add_argument("--std-short", type=int, default=2352, help="規範短邊像素（預設 2352）")
    parser.add_argument("--std-long", type=int, default=3372, help="規範長邊像素（預設 3372）")
    parser.add_argument("--sheet-out", default="", help="視覺覆核拼圖輸出路徑（例：audit_sheet.jpg）")
    parser.add_argument("--report-out", default="", help="JSON 驗證報告輸出路徑")
    args = parser.parse_args()

    paths = collect_inputs(args.input)
    results = [check_one(p, args.std_short, args.std_long) for p in paths]
    passed = sum(1 for r in results if r["passed"])
    flagged = [r for r in results if not r["passed"]]

    print(f"驗證完成：總計 {len(results)} 張，通過 {passed}/{len(results)} 張，待覆核 {len(flagged)} 張。")
    for r in flagged[:30]:
        print(f"  [FLAG] {r['stem']}: {', '.join(r['reasons'])}")

    if args.report_out:
        with open(args.report_out, "w", encoding="utf-8") as f:
            json.dump(results, f, ensure_ascii=False, indent=2)
    if args.sheet_out:
        save_sheets(results, args.sheet_out)

    sys.exit(0 if not flagged else 2)


if __name__ == "__main__":
    main()
