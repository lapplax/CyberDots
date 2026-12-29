from __future__ import annotations

from pathlib import Path

from .imaging import require_imaging


def render_linggo_mark(size_px: int):
    _, Image, ImageDraw = require_imaging()
    ss = max(size_px * 8, 512)
    img = Image.new("RGBA", (ss, ss), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    s = ss / 32.0
    draw.rounded_rectangle(
        [1 * s, 1 * s, 31 * s, 31 * s],
        radius=7 * s,
        fill=(20, 20, 19, 255),
        outline=(46, 46, 43, 255),
        width=max(2, round(1.5 * s)),
    )
    for cx, cy in [
        (6.8, 6.8),
        (25.2, 6.8),
        (11.4, 11.4),
        (16, 11.4),
        (20.6, 11.4),
        (25.2, 11.4),
        (11.4, 16),
        (25.2, 16),
        (11.4, 20.6),
        (16, 20.6),
        (20.6, 20.6),
        (25.2, 20.6),
        (6.8, 25.2),
        (25.2, 25.2),
    ]:
        r = 0.85 * s
        draw.ellipse(
            [cx * s - r, cy * s - r, cx * s + r, cy * s + r], fill=(58, 58, 54, 255)
        )
    for cx, cy, rr in [
        (21, 6.8, 2.1),
        (16, 6.8, 2.1),
        (11, 6.8, 2.1),
        (6.8, 11.2, 2.1),
        (6.8, 16, 2.1),
        (6.8, 20.8, 2.1),
        (11, 25.2, 2.1),
        (16, 25.2, 2.1),
        (21, 25.2, 2.1),
        (17.6, 16, 2.75),
    ]:
        r = rr * s
        draw.ellipse(
            [cx * s - r, cy * s - r, cx * s + r, cy * s + r], fill=(245, 245, 243, 255)
        )
    return img.resize((size_px, size_px), Image.Resampling.LANCZOS)


def render_dot_icon(
    rows: list[str],
    geom: dict[str, float],
    size_px: int,
    lit_rgb: tuple[int, int, int] = (245, 245, 243),
    unlit_rgb: tuple[int, int, int] = (48, 48, 45),
):
    _, Image, ImageDraw = require_imaging()
    ss = max(size_px * 8, 512)
    img = Image.new("RGBA", (ss, ss), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    s = ss / 100.0
    draw.rounded_rectangle(
        [3.125 * s, 3.125 * s, 96.875 * s, 96.875 * s],
        radius=21.875 * s,
        fill=(20, 20, 19, 255),
        outline=(46, 46, 43, 255),
        width=max(2, round(4.6875 * s)),
    )
    pad = geom["pad"]
    step = geom["step"]
    rl = geom["r_lit"] * s
    ru = geom["r_unlit"] * s
    for gy, row in enumerate(rows):
        cy = (pad + gy * step) * s
        for gx, ch in enumerate(row):
            cx = (pad + gx * step) * s
            if ch == "#":
                draw.ellipse(
                    [cx - rl, cy - rl, cx + rl, cy + rl], fill=(*lit_rgb, 255)
                )
            else:
                draw.ellipse(
                    [cx - ru, cy - ru, cx + ru, cy + ru], fill=(*unlit_rgb, 255)
                )
    return img.resize((size_px, size_px), Image.Resampling.LANCZOS)


def render_preview_sheet(
    src_im,
    entries: list[tuple[str, list[str], dict[str, float]]],
    out_path: Path,
) -> None:
    _, Image, ImageDraw = require_imaging()
    sizes = [128, 64, 40, 36]
    row_h = 168
    sheet_h = 170 + len(entries) * row_h
    sheet = Image.new("RGBA", (1560, sheet_h), (242, 242, 239, 255))
    sdraw = ImageDraw.Draw(sheet)

    sdraw.text((20, 46), "LingGoMark (Light)\n+ Original (Dark)", fill=(20, 20, 20, 255))
    for idx_sz, sz in enumerate(sizes):
        x0 = 260 + idx_sz * 165
        mark = render_linggo_mark(sz)
        sdraw.rectangle(
            [x0 - 8, 14, x0 + sz + 8, 14 + sz + 8],
            fill=(250, 250, 249, 255),
            outline=(220, 220, 216, 255),
        )
        sheet.alpha_composite(mark, (x0, 18))

        x1 = x0 + 640
        orig_resized = src_im.resize((sz, sz), Image.Resampling.LANCZOS)
        sdraw.rectangle(
            [x1 - 8, 14, x1 + sz + 8, 14 + sz + 8],
            fill=(20, 20, 19, 255),
        )
        sheet.alpha_composite(orig_resized, (x1, 18))

    for r_idx, (label, rows, geom) in enumerate(entries):
        y0 = 175 + r_idx * row_h
        sdraw.text((20, y0 + 36), label, fill=(20, 20, 20, 255))
        for idx_sz, sz in enumerate(sizes):
            x0 = 260 + idx_sz * 165
            icon = render_dot_icon(rows, geom, sz)
            sdraw.rectangle(
                [x0 - 8, y0 - 8, x0 + sz + 8, y0 + sz + 8],
                fill=(250, 250, 249, 255),
                outline=(220, 220, 216, 255),
            )
            sheet.alpha_composite(icon, (x0, y0))

            x1 = x0 + 640
            sdraw.rectangle(
                [x1 - 8, y0 - 8, x1 + sz + 8, y0 + sz + 8],
                fill=(16, 16, 15, 255),
            )
            sheet.alpha_composite(icon, (x1, y0))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path)
