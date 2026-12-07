"""Pinterest public-resource client used by the Hi Photos API.

The interface intentionally matches verify_dump.py:
search, user, user_boards, board_pins, pin, rss and pidget_pins.
Only Python's standard library is required.
"""
from __future__ import annotations

import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from typing import Any


class PinterestClient:
    BASE = "https://www.pinterest.com"
    USER_AGENT = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                  "AppleWebKit/537.36 (KHTML, like Gecko) "
                  "Chrome/124.0.0.0 Safari/537.36")

    def __init__(self, timeout: int = 20):
        self.timeout = timeout

    def _get(self, url: str, *, json_response: bool = True) -> Any:
        req = urllib.request.Request(url, headers={
            "User-Agent": self.USER_AGENT,
            "Accept": "application/json, text/javascript, application/xml, text/xml, */*",
            "Accept-Language": "en-US,en;q=0.9",
            "X-Requested-With": "XMLHttpRequest",
        })
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as response:
                body = response.read().decode("utf-8", "replace")
        except urllib.error.HTTPError as exc:
            detail = exc.read(500).decode("utf-8", "replace")
            raise RuntimeError(f"Pinterest returned HTTP {exc.code}: {detail}") from exc
        if not json_response:
            return body
        try:
            return json.loads(body)
        except json.JSONDecodeError as exc:
            raise RuntimeError("Pinterest returned a non-JSON response") from exc

    @staticmethod
    def _resource_data(payload: Any) -> Any:
        return (payload or {}).get("resource_response", {}).get("data", {})

    @staticmethod
    def _bookmark(payload: Any) -> str:
        resource = (payload or {}).get("resource", {})
        options = resource.get("options", {}) if isinstance(resource, dict) else {}
        marks = options.get("bookmarks", []) if isinstance(options, dict) else []
        return str(marks[0]) if marks else ""

    def _resource(self, name: str, source_url: str, options: dict,
                  context: dict | None = None) -> Any:
        data = urllib.parse.urlencode({"options": json.dumps(options), "context": json.dumps(context or {})})
        url = f"{self.BASE}/resource/{name}/get/?{urllib.parse.urlencode({'source_url': source_url})}&data={urllib.parse.quote(data, safe='')}"
        return self._get(url)

    def search(self, query: str, scope: str = "pins", page_size: int = 20,
               bookmark: str = "") -> dict:
        if not query or not query.strip():
            raise ValueError("query is required")
        if scope not in {"pins", "users", "boards"}:
            raise ValueError("scope must be pins, users, or boards")
        page_size = max(1, min(int(page_size), 100))
        source_path = f"/search/{scope}/?q={urllib.parse.quote(query)}"
        options = {
            "query": query, "scope": scope, "page_size": page_size,
            "bookmarks": [bookmark] if bookmark else [],
            "auto_correction_disabled": False, "filters": "",
            "source_url": source_path,
        }
        payload = self._resource("BaseSearchResource", source_path, options)
        data = self._resource_data(payload)
        results = data.get("results", []) if isinstance(data, dict) else []
        return {"results": results if isinstance(results, list) else [],
                "bookmark": self._bookmark(payload)}

    def _user_id(self, username: str) -> str:
        clean = username.strip().lstrip("@").rstrip("/")
        if clean.isdigit():
            return clean
        payload = self._resource("UserResource", f"/{urllib.parse.quote(clean)}/",
                                 {"username": clean})
        data = self._resource_data(payload)
        if isinstance(data, dict):
            return str(data.get("id") or data.get("user_id") or "")
        return ""

    def user(self, username: str) -> dict:
        clean = username.strip().lstrip("@").rstrip("/")
        user_id = self._user_id(clean)
        if not user_id:
            # Some Pinterest deployments resolve usernames directly.
            payload = self._resource("UserResource", f"/{urllib.parse.quote(clean)}/",
                                     {"username": clean})
            data = self._resource_data(payload)
            return data if isinstance(data, dict) else {}
        payload = self._resource("UserResource", f"/{clean}/", {"user_id": user_id})
        data = self._resource_data(payload)
        return data if isinstance(data, dict) else {}

    def user_boards(self, username: str, page_size: int = 20,
                    bookmark: str = "") -> dict:
        clean = username.strip().lstrip("@").rstrip("/")
        user_id = self._user_id(clean)
        if not user_id:
            return {"results": [], "bookmark": ""}
        source = f"/{clean}/"
        payload = self._resource("BoardsResource", source, {
            "user_id": user_id, "page_size": max(1, min(int(page_size), 100)),
            "bookmarks": [bookmark] if bookmark else [],
        })
        data = self._resource_data(payload)
        results = data.get("items", data.get("results", [])) if isinstance(data, dict) else []
        return {"results": results if isinstance(results, list) else [],
                "bookmark": self._bookmark(payload)}

    def board_pins(self, username: str, board_slug: str, page_size: int = 20,
                   bookmark: str = "") -> dict:
        clean = username.strip().lstrip("@").rstrip("/")
        board_slug = board_slug.strip().strip("/")
        boards = self.user_boards(clean, page_size=100).get("results", [])
        board = next((b for b in boards if str(b.get("url", "")).rstrip("/").endswith("/" + board_slug)
                      or str(b.get("name", "")).lower() == board_slug.lower()
                      or str(b.get("slug", "")).lower() == board_slug.lower()), None)
        board_id = str((board or {}).get("id") or "")
        if not board_id:
            # Resolve board by searching boards if user-board listing omitted it.
            candidates = self.search(board_slug, scope="boards", page_size=30)["results"]
            board = next((b for b in candidates if str(b.get("url", "")).rstrip("/").endswith("/" + board_slug)
                          and clean.lower() in str(b.get("url", "")).lower()), None)
            board_id = str((board or {}).get("id") or "")
        if not board_id:
            return {"board_id": "", "bookmark": "", "results": []}
        source = f"/{clean}/{board_slug}/"
        payload = self._resource("BoardFeedResource", source, {
            "board_id": board_id, "page_size": max(1, min(int(page_size), 100)),
            "bookmarks": [bookmark] if bookmark else [],
        })
        data = self._resource_data(payload)
        results = data.get("pins", data.get("results", [])) if isinstance(data, dict) else []
        return {"board_id": board_id, "bookmark": self._bookmark(payload),
                "results": results if isinstance(results, list) else []}

    def pin(self, pin_id: str) -> dict:
        clean_id = str(pin_id).strip()
        payload = self._resource("PinResource", f"/pin/{clean_id}/", {"id": clean_id})
        data = self._resource_data(payload)
        if isinstance(data, list):
            return data[0] if data else {}
        return data if isinstance(data, dict) else {}

    def rss(self, username: str) -> list:
        clean = urllib.parse.quote(username.strip().lstrip("@").strip("/"))
        xml = self._get(f"{self.BASE}/{clean}/feed.rss", json_response=False)
        try:
            root = ET.fromstring(xml)
        except ET.ParseError as exc:
            raise RuntimeError("Pinterest RSS feed could not be parsed") from exc
        items = []
        for item in root.findall(".//item"):
            entry = {child.tag: (child.text or "").strip() for child in list(item)}
            items.append(entry)
        return items

    def pidget_pins(self, pin_ids: list[str]) -> Any:
        ids = [str(value).strip() for value in pin_ids if str(value).strip()]
        if not ids:
            return []
        url = "https://widgets.pinterest.com/v3/pidgets/pins/info/?"
        url += urllib.parse.urlencode({"pin_ids": ",".join(ids), "prepend": "true"})
        payload = self._get(url)
        return payload.get("data", payload) if isinstance(payload, dict) else payload


def _cli() -> int:
    if len(sys.argv) < 3:
        print("usage: pinterest.py METHOD JSON_ARGS", file=sys.stderr)
        return 2
    method, raw_args = sys.argv[1], sys.argv[2]
    try:
        args = json.loads(raw_args)
        client = PinterestClient()
        allowed = {"search", "user", "user_boards", "board_pins", "pin", "rss", "pidget_pins"}
        if method not in allowed:
            raise ValueError("Unsupported Pinterest method")
        result = getattr(client, method)(**args) if isinstance(args, dict) else getattr(client, method)(*args)
        print(json.dumps(result, ensure_ascii=False))
        return 0
    except Exception as exc:
        print(str(exc), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(_cli())
