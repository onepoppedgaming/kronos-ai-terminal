"""Gor Kronos-kraven mindre strikta sa att fardigbyggda paket for nyare Python anvands.
name==X.Y.Z  ->  name>=X.Y.Z,<X+1   (samma huvudversion, inga stora andringar)
pandas       ->  pandas>=2.2.3,<3   (2.2.2 saknar fardiga filer for Python 3.13)"""
import re
import sys

src, dst = sys.argv[1], sys.argv[2]
out = []
for line in open(src, encoding="utf-8-sig"):
    line = line.strip()
    m = re.match(r"^([A-Za-z0-9_.\-\[\]]+)\s*==\s*(\d+)([0-9.]*)\s*$", line)
    if m and m.group(1).lower() == "pandas":
        line = "pandas>=2.2.3,<3"
    elif m:
        name, major, rest = m.groups()
        line = f"{name}>={major}{rest},<{int(major) + 1}"
    if re.match(r"^torch\s*>=", line) and "<" not in line:
        line += ",<3"  # samma huvudversion som Kronos byggdes for
    if line:
        out.append(line)
open(dst, "w", encoding="utf-8").write("\n".join(out) + "\n")
print("  Paket som installeras:", ", ".join(out))
