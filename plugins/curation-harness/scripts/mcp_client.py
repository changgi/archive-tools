#!/usr/bin/env python3
"""archive-tools MCP 직접 호출 클라이언트 (Streamable HTTP · JSON-RPC).

에이전트를 거치지 않고 MCP 서버의 13개 도구를 그대로 부른다 — 하네스의
'도구 커버리지' 단계와 기준값(baseline) 수집에 쓴다. 읽기 전용.
"""
from __future__ import annotations

import json
import urllib.request

DEFAULT_URL = "https://archive-tools.archives.ai.kr/api/mcp"


class MCPClient:
    def __init__(self, url: str = DEFAULT_URL, timeout: int = 90):
        self.url = url
        self.timeout = timeout
        self.session = None
        self._id = 0

    def _post(self, payload: dict) -> dict:
        data = json.dumps(payload).encode()
        req = urllib.request.Request(self.url, data=data, method="POST")
        req.add_header("Content-Type", "application/json")
        req.add_header("Accept", "application/json, text/event-stream")
        if self.session:
            req.add_header("Mcp-Session-Id", self.session)
        with urllib.request.urlopen(req, timeout=self.timeout) as r:
            self.session = r.headers.get("Mcp-Session-Id") or self.session
            body = r.read().decode("utf-8", "replace")
        if not body.strip():
            return {}
        out = None
        for chunk in body.split("\n\n"):
            for line in chunk.splitlines():
                if line.startswith("data:"):
                    out = json.loads(line[5:].strip())
        return out or {}

    def initialize(self) -> dict:
        self._id += 1
        res = self._post({"jsonrpc": "2.0", "id": self._id, "method": "initialize",
                          "params": {"protocolVersion": "2025-06-18", "capabilities": {},
                                     "clientInfo": {"name": "curation-harness", "version": "1.0"}}})
        try:
            self._post({"jsonrpc": "2.0", "method": "notifications/initialized"})
        except Exception:
            pass
        return res

    def list_tools(self) -> list[dict]:
        self._id += 1
        res = self._post({"jsonrpc": "2.0", "id": self._id, "method": "tools/list", "params": {}})
        return (res.get("result") or {}).get("tools") or []

    def call(self, name: str, args: dict | None = None) -> str:
        self._id += 1
        res = self._post({"jsonrpc": "2.0", "id": self._id, "method": "tools/call",
                          "params": {"name": name, "arguments": args or {}}})
        if "error" in res:
            raise RuntimeError(f"{name}: {res['error']}")
        content = (res.get("result") or {}).get("content") or []
        return "\n".join(c.get("text", "") for c in content if isinstance(c, dict))


if __name__ == "__main__":
    import sys
    c = MCPClient()
    c.initialize()
    if len(sys.argv) > 1:
        print(c.call(sys.argv[1], json.loads(sys.argv[2]) if len(sys.argv) > 2 else {}))
    else:
        for t in c.list_tools():
            print("-", t["name"], "·", (t.get("description") or "").split("\n")[0][:70])
