"""RIHA simulado para testes (segue riha.co.mz/docs): sessões, pagamentos, webhooks assinados, idempotência.
Uso: python3 riha_mock.py  (porta 4010). Controlo: POST /mock/config {"webhook": true|false}, POST /mock/resend {...}."""
import hashlib, hmac, json, threading, time, urllib.request, random, string
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

KEY = "sk_test_mock123"; WHSEC = "whsec_mock456"; WEBHOOK = "http://localhost:3100/api/pagamentos/riha"; BASE = "http://localhost:4010"
S, P, IDEM, CFG, SENT = {}, {}, {}, {"webhook": True}, []
FAIL = {"0000": "pin_incorrect", "1111": "insufficient_funds", "2222": "customer_timeout", "3333": "customer_cancelled", "4444": "operator_unavailable"}
rid = lambda p: p + "".join(random.choices(string.ascii_uppercase + string.digits, k=8))
counter = [random.randint(1000, 999000)]

def sign(body, t=None, secret=WHSEC):
    t = str(int(time.time()) if t is None else t)
    return f"t={t},v1=" + hmac.new(secret.encode(), f"{t}.{body}".encode(), hashlib.sha256).hexdigest()

def send_event(etype, obj, t=None, secret=WHSEC, tamper=False):
    evt = {"id": rid("evt_"), "type": etype, "created": int(time.time()), "livemode": False, "delivery": {"target": WEBHOOK, "attempt": 1}, "data": {"object": obj}}
    body = json.dumps(evt)
    sig = sign(body, t, secret)
    if tamper: body = body.replace('"livemode": false', '"livemode": false ')
    req = urllib.request.Request(WEBHOOK, data=body.encode(), headers={"Content-Type": "application/json", "Riha-Signature": sig}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=20) as r: code = r.status
    except urllib.error.HTTPError as e: code = e.code
    except Exception as e: code = str(e)
    SENT.append({"type": etype, "code": code, "id": evt["id"]}); return code, evt

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def j(self, code, obj):
        b = json.dumps(obj).encode(); self.send_response(code); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def html(self, s):
        b = s.encode(); self.send_response(200); self.send_header("Content-Type", "text/html; charset=utf-8"); self.end_headers(); self.wfile.write(b)
    def auth(self):
        if self.headers.get("Authorization") != f"Bearer {KEY}":
            self.j(401, {"error": {"type": "authentication_error", "code": "invalid_api_key", "message": "Chave inválida"}}); return False
        return True
    def body(self):
        n = int(self.headers.get("Content-Length") or 0); return self.rfile.read(n).decode()
    def do_GET(self):
        u = urlparse(self.path); parts = u.path.strip("/").split("/")
        if u.path.startswith("/v1/"):
            if not self.auth(): return
            if parts[1:3] == ["checkout", "sessions"] and len(parts) == 4:
                s = S.get(parts[3]); return self.j(200, s) if s else self.j(404, {"error": {"code": "resource_missing"}})
            if parts[1] == "payments" and len(parts) == 3:
                p = P.get(parts[2]); return self.j(200, p) if p else self.j(404, {"error": {"code": "resource_missing"}})
            return self.j(404, {"error": {"code": "not_found"}})
        if parts[0] == "c" and len(parts) == 2 and parts[1] in S:
            s = S[parts[1]]
            return self.html(f"""<!doctype html><title>RIHA · Pagar</title><h1>RIHA (simulado)</h1><p id=valor>{s['amount']/100:.2f} MT</p><p>{s.get('description','')}</p>
<form method=post action="/c/{s['id']}/pay"><select name=method><option value=mpesa>M-Pesa</option><option value=emola>e-Mola</option><option value=bim>BIM</option></select>
<input name=phone value="{(s.get('customer') or {}).get('phone','+258841234567')}"><button>Confirmar e pagar</button></form><a href="{s.get('cancel_url','')}">Cancelar</a>""")
        if u.path == "/mock/state": return self.j(200, {"sent": SENT, "sessions": list(S.values()), "payments": list(P.values())})
        self.j(404, {})
    def do_POST(self):
        u = urlparse(self.path); parts = u.path.strip("/").split("/"); raw = self.body()
        if u.path == "/v1/checkout/sessions":
            if not self.auth(): return
            k = self.headers.get("Idempotency-Key")
            if k and k in IDEM:
                if IDEM[k][0] != raw: return self.j(409, {"error": {"code": "idempotency_conflict"}})
                return self.j(200, IDEM[k][1])
            d = json.loads(raw)
            if d.get("amount", 0) < 1000 or d.get("currency") != "MZN" or not d.get("success_url"):
                return self.j(400, {"error": {"type": "invalid_request_error", "code": "parameter_invalid", "message": "Parâmetro inválido"}})
            sid = rid("cs_test_")
            s = {"id": sid, "object": "checkout.session", "status": "open", "amount": d["amount"], "currency": "MZN", "url": f"{BASE}/c/{sid}",
                 "client_reference_id": d.get("client_reference_id"), "callback_url": None, "reference_prefix": d.get("reference_prefix"), "payment": None,
                 "expires_at": d.get("expires_at") or int(time.time()) + 3600, "livemode": False,
                 "success_url": d["success_url"], "cancel_url": d.get("cancel_url"), "metadata": d.get("metadata", {}), "customer": d.get("customer"), "description": d.get("description")}
            S[sid] = s
            if k: IDEM[k] = (raw, s)
            return self.j(200, s)
        if parts[0] == "c" and len(parts) == 3 and parts[2] == "pay" and parts[1] in S:
            s = S[parts[1]]; f = parse_qs(raw); phone = f.get("phone", [""])[0]; method = f.get("method", ["mpesa"])[0]
            fail = FAIL.get(phone[-4:])
            counter[0] += 1
            pid = rid("pay_")
            p = {"id": pid, "object": "payment", "reference": f"{s.get('reference_prefix') or 'RH'}-{counter[0]:06d}", "status": "failed" if fail else "succeeded",
                 "amount": s["amount"], "fee": round(s["amount"] * 0.06), "net": s["amount"] - round(s["amount"] * 0.06), "currency": "MZN",
                 "payment_method": {"type": method, method: {"phone_last4": phone[-4:]}}, "failure_code": fail,
                 "source": {"type": "api_checkout", "checkout_session": s["id"]}, "client_reference_id": s["client_reference_id"], "metadata": s["metadata"], "livemode": False}
            P[pid] = p
            s["payment"] = pid
            if not fail: s["status"] = "complete"
            if CFG["webhook"]:
                threading.Thread(target=send_event, args=("payment.failed" if fail else "checkout.session.completed", p if fail else s), daemon=True).start()
                time.sleep(1.2)
            dest = (s["success_url"].replace("{CHECKOUT_SESSION_ID}", s["id"])) if not fail else (s.get("cancel_url") or s["success_url"])
            self.send_response(303); self.send_header("Location", dest); self.end_headers(); return
        if u.path == "/mock/config":
            CFG.update(json.loads(raw)); return self.j(200, CFG)
        if u.path == "/mock/resend":
            d = json.loads(raw); s = S[d["session"]]
            code, evt = send_event(d.get("type", "checkout.session.completed"), s, t=d.get("t"), secret=d.get("secret", WHSEC), tamper=d.get("tamper", False))
            return self.j(200, {"code": code})
        if u.path == "/mock/forge":  # webhook verdadeiramente assinado mas para sessão com valor alterado
            d = json.loads(raw); s = S[d["session"]]; s["amount"] = d["amount"]; return self.j(200, s)
        self.j(404, {})

if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 4010), H).serve_forever()
