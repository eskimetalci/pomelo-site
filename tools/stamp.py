#!/usr/bin/env python3
"""Copies the shared nav and footer into every page.

Each page marks where they go with <!-- nav --> ... <!-- /nav --> and
<!-- footer --> ... <!-- /footer -->. Edit tools/partials/, then run
`python3 tools/stamp.py` from the repo root before committing.
"""
import pathlib
import re

root = pathlib.Path(__file__).resolve().parent.parent
parts = {name: (root / "tools/partials" / f"{name}.html").read_text().rstrip("\n")
         for name in ("nav", "footer")}

for page in sorted((root / "public").glob("*.html")):
    text = page.read_text()
    new = text
    for name, html in parts.items():
        new = re.sub(rf"<!-- {name} -->.*?<!-- /{name} -->",
                     f"<!-- {name} -->\n{html}\n<!-- /{name} -->", new, flags=re.S)
    if new != text:
        page.write_text(new)
        print("stamped", page.name)
