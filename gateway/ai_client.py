#!/usr/bin/env python3
"""Клиент ОТКОС31 для внешнего помощника. Python 3, без зависимостей.

Локальная подготовка обезличенного примера без подключения к сети
    python3 ai_client.py example > proposal.json
    python3 ai_client.py check < proposal.json

После настройки доверенного сервера в OTKOS31_ORIGIN (только HTTPS-адрес
без пути) и OTKOS31_AI_TOKEN через защищённое окружение клиента
    python3 ai_client.py preview < proposal.json
    python3 ai_client.py orders

Для повтора используйте сохранённый JSON без изменений. Не передавайте
токен в чат или командную строку. Решение принимает руководитель.
"""
import argparse
import http.client
import json
import os
import re
import sys
import uuid
from urllib.parse import urlsplit


def require(condition):
    if not condition:
        raise ValueError("Проверьте предложение по схеме ai.openapi.json.")


def example():
    return {
        "kind": "create", "orderId": "DEMO_" + uuid.uuid4().hex,
        "clientId": str(uuid.uuid4()), "expectedRevision": 0,
        "payload": {
            "name": "Учебный объект", "scope": "Сверить замеры двух проёмов",
            "windows": [{"height": 1470, "width": 1200, "depth": 220, "qty": 2}],
        },
    }


def proposal(stream):
    data = stream.read(65537)
    require(len(data) <= 65536)
    op = json.loads(data)
    require(isinstance(op, dict) and set(op) == {"kind", "orderId", "clientId", "expectedRevision", "payload"})
    require(op["kind"] == "create" and type(op["expectedRevision"]) is int and op["expectedRevision"] == 0)
    for field, regex in (("clientId", r"[a-zA-Z0-9_-]{10,100}"), ("orderId", r"[a-zA-Z0-9_-]{1,96}")):
        require(isinstance(op[field], str) and re.fullmatch(regex, op[field]))
    p = op["payload"]
    require(isinstance(p, dict) and set(p) == {"name", "scope", "windows"})
    for field, limit in (("name", 120), ("scope", 1200)):
        require(isinstance(p[field], str) and p[field].strip() and len(p[field].encode("utf-16-le")) <= 2 * limit)
    require(isinstance(p["windows"], list) and len(p["windows"]) <= 100)
    for w in p["windows"]:
        require(isinstance(w, dict) and set(w) == {"height", "width", "depth", "qty"})
        for key, n in w.items():
            require(type(n) is int and 1 <= n <= (500 if key == "qty" else 30000))
    return op


def exchange(op=None):
    origin = urlsplit(os.environ.get("OTKOS31_ORIGIN", ""))
    token = os.environ.get("OTKOS31_AI_TOKEN", "")
    if (origin.scheme != "https" or not origin.hostname or origin.username is not None
            or origin.path not in ("", "/") or origin.query or origin.fragment
            or not re.fullmatch(r"[a-zA-Z0-9_-]{43,128}", token)):
        raise SystemExit("Проверьте OTKOS31_ORIGIN и OTKOS31_AI_TOKEN.")
    # HTTPSConnection verifies the certificate and never follows redirects.
    conn = http.client.HTTPSConnection(origin.hostname, origin.port, timeout=15)
    headers = {"Authorization": "Bearer " + token, "Accept": "application/json"}
    try:
        if op is None:
            conn.request("GET", "/api/otkos/v1/ai/orders", headers=headers)
        else:
            headers["Content-Type"] = "application/json"
            body = json.dumps(op, ensure_ascii=False).encode("utf-8")
            conn.request("POST", "/api/otkos/v1/ai/preview", body=body, headers=headers)
        response = conn.getresponse()
        if response.status != 200:
            raise SystemExit(f"Сервер ответил HTTP {response.status}. Проверьте доступ и состояние предложения.")
        return json.loads(response.read(2_000_000))
    finally:
        conn.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("command", choices=["example", "check", "orders", "preview"])
    command = parser.parse_args().command
    if command == "example":
        result = example()
    elif command == "orders":
        result = exchange()
    else:
        operation = proposal(sys.stdin.buffer)
        result = {"valid": True} if command == "check" else exchange(operation)
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, RecursionError, OSError, http.client.HTTPException):
        sys.exit("Проверьте JSON, адрес и связь. Если запрос уже отправлен, сверьте результат у руководителя.")
