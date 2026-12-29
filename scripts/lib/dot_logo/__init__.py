from .emitters import build_svg, build_tsx
from .geometry import (
    default_pad_for_n,
    default_unlit_ratio_for_n,
    fmt_num,
    load_matrix,
    matrix_bbox_and_counts,
    parse_crop,
    parse_int_list,
    resolve_geometry,
)
from .imaging import (
    detect_slit_hints,
    eval_matrix_against_mask,
    extract_foreground,
    sample_grid,
)
from .preview import render_dot_icon, render_linggo_mark, render_preview_sheet

__all__ = [
    "build_svg",
    "build_tsx",
    "default_pad_for_n",
    "default_unlit_ratio_for_n",
    "detect_slit_hints",
    "eval_matrix_against_mask",
    "extract_foreground",
    "fmt_num",
    "load_matrix",
    "matrix_bbox_and_counts",
    "parse_crop",
    "parse_int_list",
    "render_dot_icon",
    "render_linggo_mark",
    "render_preview_sheet",
    "resolve_geometry",
    "sample_grid",
]
