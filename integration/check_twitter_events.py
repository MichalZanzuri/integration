# -*- coding: utf-8 -*-
import urllib.request, json, sys, io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

r = urllib.request.urlopen("http://localhost:3001/api/analysis/live", timeout=8)
data = json.loads(r.read().decode("utf-8"))
events = data.get("data", {}).get("events", []) if data.get("ok") else []

print(f"Total events: {len(events)}\n")

keywords = ["ישראל", "אזעקה", "חירום", "עזה", "צפון", "israel", "alert", "rocket", "kann", "pikud", "ynet", "idf"]

for kw in keywords:
    matches = [e for e in events
               if kw.lower() in (e.get("title") or "").lower()
               or kw.lower() in " ".join(e.get("sources") or []).lower()]
    tag = f"keyword '{kw}'"
    if matches:
        print(f"{tag} -> {len(matches)} events:")
        for e in matches[:2]:
            src = ",".join(e.get("sources", []))
            title = e.get("title", "")
            print(f"  [{src}] {title}")
    else:
        print(f"{tag} -> no match")
