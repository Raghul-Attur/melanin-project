"""Quick smoke-test for POST /analyze.

Usage:
    python test_analyze.py path/to/face.jpg
"""

import base64
import json
import sys
import urllib.request

if len(sys.argv) < 2:
    print("Usage: python test_analyze.py <path-to-image.jpg>")
    sys.exit(1)

with open(sys.argv[1], "rb") as f:
    b64 = base64.b64encode(f.read()).decode()

data_url = f"data:image/jpeg;base64,{b64}"

payload = json.dumps({
    "frames": [{"data": data_url, "scenario": "outdoor"}]
}).encode()

req = urllib.request.Request(
    "http://localhost:8000/analyze",
    data=payload,
    headers={"Content-Type": "application/json"},
    method="POST",
)

try:
    with urllib.request.urlopen(req) as resp:
        result = json.loads(resp.read())
except urllib.error.HTTPError as e:
    print(f"HTTP {e.code}:", json.loads(e.read()))
    sys.exit(1)

st = result["skin_tone"]
print(f"\nSkin tone")
print(f"  L={st['L']}  a={st['a']}  b={st['b']}")
print(f"  MST estimate : {st['mst_estimate']}")
print(f"  Undertone    : {st['undertone']['dominant']} (confidence {st['undertone']['confidence']:.0%})")
print(f"  Confidence   : {st['confidence']}")
print(f"  Frames used  : {st['frames_used']} / discarded {st['frames_discarded']}")

print(f"\nTop matches")
for m in result["matches"]:
    print(f"  [{m['rating']}] {m['brand']} {m['shade_name']}  ΔE={m['delta_e']}  score={m['match_score']}  ({m['undertone']})")
