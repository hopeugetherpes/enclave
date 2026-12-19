"""Fail closed unless Android lint produced complete, matching zero-error reports."""
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

xml, report = map(Path, sys.argv[1:])
root = ET.parse(xml).getroot()
if root.tag != "issues" or not root.get("format"):
    sys.exit("Invalid lint XML report")
issues = root.findall("issue")
errors = sum(i.get("severity") in {"Fatal", "Error"} for i in issues)
warnings = sum(i.get("severity") == "Warning" for i in issues)
text = report.read_text()
summary = re.search(r"(?m)^(\d+) errors?, (\d+) warnings?\s*\Z", text.strip())
if not summary or tuple(map(int, summary.groups())) != (errors, warnings):
    sys.exit("Missing or inconsistent lint report summary")
if errors:
    sys.exit(f"Android lint found {errors} errors")
print(f"Verified lint reports: {errors} errors, {warnings} warnings")
