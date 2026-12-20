"""Build a separate interaction sandbox from the existing table build."""
from pathlib import Path

dist = Path(__file__).resolve().parents[1] / "dist"
html = (dist / "index.html").read_text(encoding="utf-8")
boot = "window.__T = G;"
if html.count(boot) != 1 or "dicheng-table-v1" not in html:
    raise RuntimeError("Check table bootstrap and storage key before generating the demo")
demo = html.replace("dicheng-table-v1", "dicheng-civic-69").replace(
    boot, "window.__CITY_LAB__=true;" + boot
)
(dist / "city.html").write_text(demo, encoding="utf-8")
