"""
Kronos Forecast 3.0 - lokal server.

Riktiga priser for XAUUSD (guld), NQ (Nasdaq 100) och ES (S&P 500) fran Yahoo Finance,
AI-prognoser fran Kronos, ekonomiska nyheter fran Forex Factory, backtest och demokonto.
Allt kor gratis pa din egen dator.

Start:        python server.py                  (http://localhost:8000)
Mobil:        python server.py --host 0.0.0.0   (nas fran telefonen pa samma wifi)
Testlage:     python server.py --mock           (pahittad data, ingen modell)
Nattkorning:  python server.py --natt           (manga backtest, sparas i resultat/)
"""
import argparse
import json
import math
import os
import random
import re
import socket
import sys
import threading
import time
import urllib.parse
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

import numpy as np
import pandas as pd

os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")  # tyst varning pa Windows

VERSION = "3.8"
HERE = os.path.dirname(os.path.abspath(__file__))
KRONOS_DIR = os.path.join(HERE, "Kronos")
DATA_DIR = "/data" if os.path.isdir("/data") and os.access("/data", os.W_OK) else HERE
RESULT_DIR = os.path.join(DATA_DIR, "resultat")
HORIZON = 24
def parse_iv(iv):
    """'1m', '7m', '45m', '3h', '2d', '1w' -> minuter (eller None om ogiltig)."""
    m = re.fullmatch(r"(\d{1,4})(m|h|d|w)", str(iv or ""))
    if not m:
        return None
    n, u = int(m.group(1)), m.group(2)
    lim = {"m": 1440, "h": 24, "d": 7, "w": 1}[u]
    if not 1 <= n <= lim:
        return None
    return n * {"m": 1, "h": 60, "d": 1440, "w": 10080}[u]


class _Steps(dict):
    """Tidsram -> minuter. Fungerar for alla giltiga egna tidsramar, inte bara de fasta."""
    def __missing__(self, k):
        v = parse_iv(k)
        if v is None:
            raise KeyError(k)
        self[k] = v
        return v

    def __contains__(self, k):
        return dict.__contains__(self, k) or parse_iv(k) is not None


STEP_MIN = _Steps({"1m": 1, "2m": 2, "3m": 3, "4m": 4, "5m": 5, "15m": 15, "30m": 30, "1h": 60, "2h": 120,
                   "4h": 240, "1d": 1440, "1w": 10080})
NATIVE = {1: ("1m", "7d", "1m"), 2: ("2m", "60d", "2m"), 5: ("5m", "60d", "5m"), 15: ("15m", "60d", "15m"),
          30: ("30m", "60d", "30m"), 60: ("60m", "730d", "1h"), 1440: ("1d", "max", "1d"), 10080: ("1wk", "max", "1w")}


def plan(interval):
    """Vilken Yahoo-data som hamtas for en tidsram, och om den ska byggas om (resample)."""
    mins = STEP_MIN[interval]
    if mins in NATIVE:
        return NATIVE[mins] + (None,)
    if mins % 1440 == 0:
        base = NATIVE[1440]
    elif mins % 60 == 0:
        base = NATIVE[60]
    else:
        base = next(NATIVE[b] for b in (30, 15, 5, 2, 1) if mins % b == 0)
    return base + (f"{mins}min",)
YAHOO = {"XAUUSD": ["GC=F", "XAUUSD=X"], "NQ": ["NQ=F"], "ES": ["ES=F"]}
LABELS = {"XAUUSD": "XAUUSD (guld)", "NQ": "NQ (Nasdaq 100)", "ES": "ES (S&P 500)"}
YAHOO_IV = {"5m": ("5m", "60d"), "15m": ("15m", "60d"), "30m": ("30m", "60d"),
            "1h": ("60m", "730d"), "2h": ("60m", "730d"), "4h": ("60m", "730d"),
            "1d": ("1d", "max"), "1w": ("1wk", "max")}
MODELS = {"Kronos-mini": ("Kronos-Tokenizer-2k", 2048), "Kronos-small": ("Kronos-Tokenizer-base", 512),
          "Kronos-base": ("Kronos-Tokenizer-base", 512)}
STATE_KEYS = {"konto", "ritningar", "installningar"}

MOCK = False
DEVICE = "auto"
predictors = {}
model_lock = threading.Lock()
compute_lock = threading.Lock()
file_lock = threading.Lock()
cache = {}
cache_lock = threading.Lock()


def log(msg):
    print(msg, flush=True)


def now_utc():
    return pd.Timestamp.now(tz="UTC").tz_localize(None)


# ---------------------------------------------------------------- data
def fetch_yahoo(symbol, interval):
    """Hamtar fran alla kallor for marknaden och valjer den med farskast data.
    (Yahoos XAUUSD=X kan sluta uppdateras utan forvarning - da tas GC=F.)"""
    best, last_err = None, None
    for tk in YAHOO[symbol]:
        try:
            df = _fetch_one(tk, symbol, interval)
        except Exception as e:
            last_err = e
            continue
        if best is None or df["timestamps"].iloc[-1] > best["timestamps"].iloc[-1] + pd.Timedelta(minutes=STEP_MIN[interval]):
            best = df
        age = now_utc() - best["timestamps"].iloc[-1]
        if age < pd.Timedelta(minutes=max(3 * STEP_MIN[interval], 240)):
            break  # farsk nog, ingen anledning att prova fler kallor
    if best is None:
        raise RuntimeError(f"Kunde inte hamta {symbol} {interval} fran Yahoo Finance: {last_err}")
    return best


def _fetch_one(tk, symbol, interval):
    yi, rng, base, rule = plan(interval)
    last_err = None
    if True:
        for host in ["query1", "query2"]:
            url = (f"https://{host}.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(tk)}?"
                   + urllib.parse.urlencode({"interval": yi, "range": rng}))
            try:
                req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=25) as r:
                    res = json.loads(r.read().decode())["chart"]["result"][0]
                q = res["indicators"]["quote"][0]
                df = pd.DataFrame({
                    "timestamps": pd.to_datetime(res["timestamp"], unit="s"),
                    "open": q["open"], "high": q["high"], "low": q["low"],
                    "close": q["close"], "volume": q.get("volume") or 0})
                df = df.dropna(subset=["open", "high", "low", "close"])
                df = df[(df["high"] >= df["low"]) & (df["close"] > 0)]
                df["volume"] = df["volume"].fillna(0).astype(float)
                df = clean_wicks(df)
                df = fill_gaps(symbol, base, df.sort_values("timestamps").reset_index(drop=True))
                if rule:  # egen tidsram: bygg av en mindre Yahoo-tidsram
                    df = (df.set_index("timestamps").resample(rule)
                          .agg({"open": "first", "high": "max", "low": "min", "close": "last", "volume": "sum",
                                "filled": "min"} if "filled" in df else
                               {"open": "first", "high": "max", "low": "min", "close": "last", "volume": "sum"})
                          .dropna(subset=["open", "close"]).reset_index())
                df = df.drop_duplicates("timestamps", keep="last").sort_values("timestamps")
                df["amount"] = df["volume"] * df["close"]
                df = df.reset_index(drop=True)
                if len(df) < 100:
                    raise RuntimeError(f"for lite data for {tk}")
                log(f"  {symbol} {interval}: {tk} fran Yahoo ({len(df)} candles, senaste {df['timestamps'].iloc[-1]} UTC)")
                return df
            except Exception as e:
                last_err = e
    raise RuntimeError(f"{tk}: {last_err}")


# ---------------------------------------------------------------- ifyllnad av luckor
# Yahoo saknar ibland timmar da marknaden ar oppen (t.ex. amerikanska helgdagar).
# Da fylls luckan fran Binances gratis-API (guld: XAUUSDT/PAXG, Nasdaq: QQQUSDT,
# S&P 500: SPYUSDT), omraknat till terminens prisniva. Ifyllda candles markeras.
FILL_SRC = {"XAUUSD": [("fapi", "XAUUSDT"), ("spot", "PAXGUSDT")],
            "NQ": [("fapi", "QQQUSDT")], "ES": [("fapi", "SPYUSDT")]}
BINANCE_IV = {"1m": "1m", "5m": "5m", "15m": "15m", "30m": "30m", "1h": "1h"}
TAIL_FILL = {"XAUUSD"}  # guld: fortsatt fram till nu nar terminen stangt tidigt (som spotguld hos TradingView)
FILL_FILE = os.path.join(DATA_DIR, "fill_cache.json")
fill_cache = None
fill_recent = {}  # luckor fran senaste dygnet: kort minne (5 min) i stallet for disk
fill_lock = threading.Lock()


def stockholm_hour_weekday(ts):
    """Lokal timme och veckodag i Sverige (vinter UTC+1, sommar UTC+2), utan extra paket."""
    years = ts.dt.year
    off = pd.Series(1, index=ts.index)
    for y in years.unique():
        mar = pd.Timestamp(year=int(y), month=3, day=31)
        oct_ = pd.Timestamp(year=int(y), month=10, day=31)
        start = mar - pd.Timedelta(days=(mar.weekday() + 1) % 7) + pd.Timedelta(hours=1)
        end = oct_ - pd.Timedelta(days=(oct_.weekday() + 1) % 7) + pd.Timedelta(hours=1)
        m = (years == y) & (ts >= start) & (ts < end)
        off[m] = 2
    local = ts + pd.to_timedelta(off, unit="h")
    return local.dt.hour, local.dt.weekday


def _binance(kind, sym, iv, start_ms, end_ms):
    host = "https://fapi.binance.com/fapi/v1/klines" if kind == "fapi" else "https://api.binance.com/api/v3/klines"
    out, cur = [], start_ms
    while cur < end_ms and len(out) < 20000:
        url = host + "?" + urllib.parse.urlencode({"symbol": sym, "interval": iv, "startTime": cur,
                                                   "endTime": end_ms, "limit": 1000})
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=15) as r:
            rows = json.loads(r.read().decode())
        if not rows:
            break
        out += rows
        cur = rows[-1][0] + 1
        if len(rows) < 1000:
            break
    return out


def fill_gaps(symbol, interval, df):
    global fill_cache
    if MOCK or symbol not in FILL_SRC or interval not in BINANCE_IV or len(df) < 100:
        return df
    step = pd.Timedelta(minutes=STEP_MIN[interval])
    ts = df["timestamps"]
    tail = symbol in TAIL_FILL
    now = now_utc()
    g_end = now.floor(f"{STEP_MIN[interval]}min") if tail else ts.iloc[-1]
    grid = pd.Series(pd.date_range(ts.iloc[0], max(g_end, ts.iloc[-1]), freq=step))
    hour, wd = stockholm_hour_weekday(grid)
    grid = grid[(wd < 5) & (hour != 23)]  # mandag-fredag 00-23 svensk tid
    have = set(to_ms(ts).astype("int64"))
    missing = grid[~to_ms(grid).astype("int64").isin(have)]
    if not tail:
        missing = missing[missing < ts.iloc[-1] - step * 3]  # svansen lamnas at Yahoo
    if missing.empty:
        df["filled"] = False
        return df
    # gruppera i luckor, sla ihop narliggande sa att det blir fa anrop
    gaps, cur = [], [missing.iloc[0], missing.iloc[0]]
    for t in missing.iloc[1:]:
        if t - cur[1] <= step * 400:
            cur[1] = t
        else:
            gaps.append(cur)
            cur = [t, t]
    gaps.append(cur)
    with fill_lock:
        if fill_cache is None:
            fill_cache = read_json(FILL_FILE, {})
    rows, changed = [], False
    close_by_t = dict(zip(to_ms(ts).astype("int64"), df["close"]))
    for g0, g1 in gaps[-60:]:
        a = int((g0 - step * 60 - pd.Timestamp("1970-01-01")) / pd.Timedelta(milliseconds=1))
        b = int((g1 + step * 60 - pd.Timestamp("1970-01-01")) / pd.Timedelta(milliseconds=1))
        for kind, bsym in FILL_SRC[symbol]:
            key = f"{bsym}|{interval}|{a}|{b}"
            kl = fill_cache.get(key)
            ttl = 20 if g1 >= now - step * 3 else 300
            if kl is None and key in fill_recent and time.time() - fill_recent[key][0] < ttl:
                kl = fill_recent[key][1]
            if kl is None:
                try:
                    kl = [[int(k[0]), float(k[1]), float(k[2]), float(k[3]), float(k[4])]
                          for k in _binance(kind, bsym, BINANCE_IV[interval], a, b)]
                except Exception as e:
                    log(f"    ifyllnad {bsym}: {e}")
                    kl = None
                if kl is not None and (g1 < now - pd.Timedelta(days=1)):
                    fill_cache[key] = kl  # spara bara avslutade luckor
                    changed = True
                elif kl is not None:
                    fill_recent[key] = (time.time(), kl)
            if not kl:
                continue
            ratios = [close_by_t[k[0]] / k[4] for k in kl if k[0] in close_by_t and k[4] > 0]
            if len(ratios) < 5:
                continue
            r = float(np.median(ratios))
            need = set(to_ms(missing[(missing >= g0) & (missing <= g1)]).astype("int64").tolist())
            for k in kl:
                if k[0] in need:
                    rows.append([pd.Timestamp(k[0], unit="ms"), k[1] * r, k[2] * r, k[3] * r, k[4] * r])
            break
    if changed:
        with fill_lock:
            try:
                if len(fill_cache) > 400:
                    fill_cache = dict(list(fill_cache.items())[-300:])
                write_json(FILL_FILE, fill_cache)
            except Exception:
                pass
    df = df.copy()
    df["filled"] = False
    if rows:
        add = pd.DataFrame(rows, columns=["timestamps", "open", "high", "low", "close"])
        add["volume"] = 0.0
        add["amount"] = 0.0
        add["filled"] = True
        df = pd.concat([df, add], ignore_index=True).sort_values("timestamps").reset_index(drop=True)
        log(f"    fyllde {len(rows)} saknade candles for {symbol} {interval} fran Binance")
    return df


def clean_wicks(df, k=8.0):
    """Yahoos terminsserier (GC=F, NQ=F, ES=F) blandar ihop tva kontrakt nar de rullas,
    och da far candles orimligt langa vekar. En veke som ar langre an k ganger den
    typiska rorelsen mellan stangningar kortas till den gransen. Kroppar (open/close) rors inte."""
    if len(df) < 50:
        return df
    df = df.reset_index(drop=True).copy()
    move = df["close"].diff().abs()
    typ = move.rolling(401, center=True, min_periods=20).median().bfill().ffill()
    typ = typ.clip(lower=df["close"] * 0.0002)  # aldrig orimligt liten grans
    lim = typ * k
    top = df[["open", "close"]].max(axis=1)
    bot = df[["open", "close"]].min(axis=1)
    hi_new = df["high"].clip(upper=top + lim)
    lo_new = df["low"].clip(lower=bot - lim)
    n = int((hi_new < df["high"]).sum() + (lo_new > df["low"]).sum())
    df["high"], df["low"] = hi_new, lo_new
    if n:
        log(f"    rattade {n} orimligt langa vekar (kontraktsrullning hos Yahoo)")
    return df


def mock_series(symbol, interval):
    key = ("mock", symbol, interval)
    if key in cache:
        return cache[key][1]
    rnd = random.Random(hash((symbol, interval)) & 0xffff)
    p = {"XAUUSD": 3600.0, "NQ": 25000.0, "ES": 7000.0}.get(symbol, 50 + (abs(hash(symbol)) % 500))
    n = {"5m": 16000, "15m": 5500, "30m": 2800, "1h": 11000, "2h": 6000, "4h": 3000,
         "1d": 6000, "1w": 1300}.get(interval, 6000)
    step = pd.Timedelta(minutes=STEP_MIN[interval])
    t0 = now_utc().floor("min") - step * (n - 1)
    vol = 0.0035 * math.sqrt(STEP_MIN[interval] / 60)
    rows = []
    for i in range(n):
        o = p
        p = max(1.0, p * math.exp(rnd.gauss(0.00002, vol)))
        rows.append([t0 + step * i, o, max(o, p) * (1 + abs(rnd.gauss(0, vol / 3))),
                     min(o, p) * (1 - abs(rnd.gauss(0, vol / 3))), p, float(rnd.randint(200, 5000)), 0.0])
    df = pd.DataFrame(rows, columns=["timestamps", "open", "high", "low", "close", "volume", "amount"])
    df["amount"] = df["volume"] * df["close"]
    cache[key] = (time.time(), df)
    return df


SYM_RE = re.compile(r"^(XAUUSD|NQ|ES)$|^Y:[A-Za-z0-9.\-=^&]{1,24}$|^BF?:[A-Z0-9]{2,24}$")
BIN_NATIVE = {1: "1m", 3: "3m", 5: "5m", 15: "15m", 30: "30m", 60: "1h", 120: "2h", 240: "4h", 360: "6h",
              480: "8h", 720: "12h", 1440: "1d", 4320: "3d", 10080: "1w"}


def valid_symbol(sym):
    return bool(SYM_RE.match(sym or ""))


def label_of(sym):
    return LABELS.get(sym) or sym.split(":", 1)[-1]


def fetch_binance_series(symbol, interval, count=6000):
    kind = "fapi" if symbol.startswith("BF:") else "spot"
    bsym = symbol.split(":", 1)[1]
    mins = STEP_MIN[interval]
    base = mins if mins in BIN_NATIVE else max(b for b in BIN_NATIVE if b <= mins and mins % b == 0)
    now_ms = int(time.time() * 1000)
    start = now_ms - count * base * 60000
    kl = _binance(kind, bsym, BIN_NATIVE[base], start, now_ms)
    if not kl:
        raise RuntimeError(f"Binance gav ingen data for {bsym}")
    df = pd.DataFrame([[pd.Timestamp(int(k[0]), unit="ms"), float(k[1]), float(k[2]), float(k[3]), float(k[4]),
                        float(k[5])] for k in kl], columns=["timestamps", "open", "high", "low", "close", "volume"])
    if base != mins:
        df = (df.set_index("timestamps").resample(f"{mins}min")
              .agg({"open": "first", "high": "max", "low": "min", "close": "last", "volume": "sum"})
              .dropna(subset=["open", "close"]).reset_index())
    df = df.drop_duplicates("timestamps", keep="last").sort_values("timestamps").reset_index(drop=True)
    df["amount"] = df["volume"] * df["close"]
    log(f"  {symbol} {interval}: Binance ({len(df)} candles)")
    return df


def fetch_any(symbol, interval):
    if symbol in YAHOO:
        return fetch_yahoo(symbol, interval)
    if symbol.startswith("Y:"):
        return _fetch_one(symbol[2:], symbol, interval)
    return fetch_binance_series(symbol, interval)


def get_series(symbol, interval, max_age=20):
    """Hela historiken inklusive den candle som pagar just nu."""
    if MOCK:
        return mock_series(symbol, interval)
    key = (symbol, interval)
    with cache_lock:
        hit = cache.get(key)
    if hit and time.time() - hit[0] < max_age:
        return hit[1]
    try:
        df = fetch_any(symbol, interval)
    except Exception:
        if hit:  # kallan strular: anvand senaste kanda data
            return hit[1]
        raise
    with cache_lock:
        cache[key] = (time.time(), df)
    return df


def closed(df, interval):
    """Bara stangda candles (for Kronos och backtest)."""
    end = df["timestamps"] + pd.Timedelta(minutes=STEP_MIN[interval])
    return df[end <= now_utc()].reset_index(drop=True) if not MOCK else df.iloc[:-1].reset_index(drop=True)


def to_ms(series):
    """Tidsstampel -> millisekunder (oberoende av pandas interna tidsupplosning)."""
    return (series - pd.Timestamp("1970-01-01")) // pd.Timedelta(milliseconds=1)


def candles_json(df):
    t = to_ms(df["timestamps"]).astype("int64").tolist()
    out = {"t": t, "o": df["open"].round(6).tolist(), "h": df["high"].round(6).tolist(),
           "l": df["low"].round(6).tolist(), "c": df["close"].round(6).tolist(),
           "v": df["volume"].round(0).tolist()}
    if "filled" in df:
        f = df["filled"].fillna(False).astype(bool).to_numpy()
        out["f"] = [int(i) for i in np.nonzero(f)[0]]
    return out


quote_cache = {}


def _quote_one(sym):
    hit = quote_cache.get(sym)
    if hit and time.time() - hit[0] < 60:
        return hit[1]
    try:
        if MOCK or sym in YAHOO:
            d = get_series(sym, "1d", max_age=60)
            last, prev = float(d["close"].iloc[-1]), float(d["close"].iloc[-2])
            if not MOCK and sym in YAHOO:
                try:
                    last = float(get_series(sym, "5m", max_age=60)["close"].iloc[-1])
                except Exception:
                    pass
            q = {"last": last, "prev": prev, "high": float(d["high"].iloc[-1]), "low": float(d["low"].iloc[-1]),
                 "vol": float(d["volume"].iloc[-1])}
        elif sym.startswith("Y:"):
            url = (f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(sym[2:])}?"
                   + urllib.parse.urlencode({"interval": "1d", "range": "5d"}))
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=15) as r:
                res = json.loads(r.read().decode())["chart"]["result"][0]
            m = res.get("meta", {})
            pairs = [(t, c) for t, c in zip(res.get("timestamp", []), res["indicators"]["quote"][0].get("close", []))
                     if c is not None]
            last = float(m.get("regularMarketPrice") or pairs[-1][1])
            today = bool(pairs) and abs(pairs[-1][1] - last) <= abs(last) * 1e-6  # sista dagscandlen ar den senaste handelsdagen
            if today and len(pairs) >= 2:
                prev = float(pairs[-2][1])
            elif pairs:
                prev = float(pairs[-1][1])
            else:
                prev = float(m.get("chartPreviousClose") or last)
            q = {"last": last, "prev": prev, "high": m.get("regularMarketDayHigh"), "low": m.get("regularMarketDayLow"),
                 "vol": m.get("regularMarketVolume"), "currency": m.get("currency")}
        else:
            kind = "fapi" if sym.startswith("BF:") else "spot"
            host = "https://fapi.binance.com/fapi/v1/ticker/24hr" if kind == "fapi" else "https://api.binance.com/api/v3/ticker/24hr"
            req = urllib.request.Request(host + "?symbol=" + sym.split(":", 1)[1], headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=15) as r:
                t = json.loads(r.read().decode())
            last = float(t["lastPrice"])
            q = {"last": last, "prev": last - float(t["priceChange"]), "high": float(t["highPrice"]),
                 "low": float(t["lowPrice"]), "vol": float(t["volume"])}
        q.update(symbol=sym, label=label_of(sym), chg=q["last"] - q["prev"],
                 pct=(q["last"] - q["prev"]) / q["prev"] * 100 if q["prev"] else 0)
    except Exception as e:
        q = {"symbol": sym, "label": label_of(sym), "error": str(e)}
    quote_cache[sym] = (time.time(), q)
    return q


def quotes_for(symbols):
    from concurrent.futures import ThreadPoolExecutor
    syms = [s for s in symbols if valid_symbol(s)][:80]
    with ThreadPoolExecutor(8) as ex:
        return list(ex.map(_quote_one, syms))


search_cache = {}


def search_symbols(q):
    q = (q or "").strip()
    if not q:
        return []
    out = []
    try:  # Yahoo: aktier, index, terminer, valutor, ETF:er
        url = "https://query2.finance.yahoo.com/v1/finance/search?" + urllib.parse.urlencode(
            {"q": q, "quotesCount": 20, "newsCount": 0, "listsCount": 0})
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=10) as r:
            for it in json.loads(r.read().decode()).get("quotes", []):
                if not it.get("symbol"):
                    continue
                out.append({"id": "Y:" + it["symbol"], "symbol": it["symbol"],
                            "name": it.get("shortname") or it.get("longname") or it["symbol"],
                            "exch": it.get("exchDisp") or it.get("exchange") or "", "type": it.get("typeDisp") or it.get("quoteType") or "",
                            "src": "Yahoo"})
    except Exception as e:
        log(f"  sok Yahoo: {e}")
    for kind, url, prefix, typ in [("spot", "https://api.binance.com/api/v3/ticker/price", "B:", "Krypto (spot)"),
                                   ("fapi", "https://fapi.binance.com/fapi/v1/ticker/price", "BF:", "Binance-termin (perp)")]:
        try:
            hit = search_cache.get(kind)
            if not hit or time.time() - hit[0] > 6 * 3600:
                req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=10) as r:
                    hit = (time.time(), [x["symbol"] for x in json.loads(r.read().decode())])
                search_cache[kind] = hit
            uq = q.upper().replace("/", "").replace(" ", "")
            m = [x for x in hit[1] if uq in x]
            m.sort(key=lambda x: (not x.startswith(uq), not x.endswith("USDT"), len(x)))
            out += [{"id": prefix + x, "symbol": x, "name": x, "exch": "Binance", "type": typ, "src": "Binance"} for x in m[:12]]
        except Exception as e:
            log(f"  sok Binance: {e}")
    if MOCK and not out:
        out = [{"id": f"Y:{q.upper()}", "symbol": q.upper(), "name": f"{q.upper()} (test)", "exch": "Test", "type": "Aktie", "src": "Yahoo"},
               {"id": f"B:{q.upper()}USDT", "symbol": f"{q.upper()}USDT", "name": f"{q.upper()}USDT", "exch": "Binance", "type": "Krypto (spot)", "src": "Binance"}]
    return out


def quotes():
    out = []
    for sym in YAHOO:
        try:
            d = get_series(sym, "1d", max_age=60)
            last = float(d["close"].iloc[-1])
            if not MOCK:
                try:  # senaste pris fran 5m-data om den finns (farskare)
                    last = float(get_series(sym, "5m", max_age=60)["close"].iloc[-1])
                except Exception:
                    pass
            prev = float(d["close"].iloc[-2])
            out.append({"symbol": sym, "label": LABELS[sym], "last": last, "prev": prev,
                        "chg": last - prev, "pct": (last - prev) / prev * 100})
        except Exception as e:
            out.append({"symbol": sym, "label": LABELS[sym], "error": str(e)})
    return out


# ---------------------------------------------------------------- modeller
def get_predictor(name):
    if MOCK:
        return None
    with model_lock:
        if name in predictors:
            return predictors[name]
        sys.path.insert(0, KRONOS_DIR)
        from model import Kronos, KronosTokenizer, KronosPredictor  # noqa: E402
        import torch
        device = DEVICE
        if device == "auto":
            device = "cuda:0" if torch.cuda.is_available() else "cpu"
        tok_name, max_ctx = MODELS[name]
        log(f"Laddar {name} pa {device} (forsta gangen laddas modellen ned)...")
        tok = KronosTokenizer.from_pretrained(f"NeoQuasar/{tok_name}")
        mdl = Kronos.from_pretrained(f"NeoQuasar/{name}")
        try:
            pr = KronosPredictor(mdl, tok, device=device, max_context=max_ctx)
        except TypeError:
            pr = KronosPredictor(mdl, tok, max_context=max_ctx)
        predictors[name] = pr
        log(f"{name} ar redo ({torch.get_num_threads()} processortradar).")
        return pr


def kronos_paths(model, x_df, y_ts, samples):
    cols = ["open", "high", "low", "close", "volume", "amount"]
    x = x_df[cols].reset_index(drop=True)
    xt = x_df["timestamps"].reset_index(drop=True)
    yt = pd.Series(list(y_ts)).reset_index(drop=True)
    pr = get_predictor(model)
    if pr is None:  # testlage: slumpvandring med lite trend
        p0 = float(x["close"].iloc[-1])
        rets = np.diff(np.log(x["close"].values[-200:]))
        drift = rets[-24:].mean() * 0.5
        time.sleep(0.05 + len(x) / 20000)
        return [list(p0 * np.exp(np.cumsum(np.random.choice(rets, HORIZON) + drift))) for _ in range(samples)]
    with compute_lock:
        try:
            dfs = pr.predict_batch(
                df_list=[x] * samples, x_timestamp_list=[xt] * samples,
                y_timestamp_list=[yt] * samples, pred_len=HORIZON,
                T=1.0, top_p=0.9, sample_count=1, verbose=False)
        except AttributeError:  # aldre Kronos utan predict_batch
            dfs = [pr.predict(df=x, x_timestamp=xt, y_timestamp=yt, pred_len=HORIZON,
                              T=1.0, top_p=0.9, sample_count=1) for _ in range(samples)]
    return [[float(v) for v in d["close"].values] for d in dfs]


def baseline_paths(closes, samples, seed=None):
    """'Slumpmodellen': drar slumpvis bland de senaste 240 candlarnas forandringar."""
    rng = np.random.default_rng(seed)
    rets = np.diff(np.log(np.asarray(closes, dtype=float)[-241:]))
    p0 = float(closes[-1])
    return [list(p0 * np.exp(np.cumsum(rng.choice(rets, HORIZON)))) for _ in range(samples)]


def summarize(paths, p0, real=None):
    fin = np.sort([p[-1] for p in paths])
    n = len(fin)
    q = lambda f: float(fin[int(f * (n - 1))])
    s = {"med": q(.5), "p10": q(.1), "p90": q(.9), "up": int((fin > p0).sum()), "n": n,
         "width": (q(.9) - q(.1)) / p0 * 100}
    if real is not None:
        s["hit"] = bool(s["p10"] <= real <= s["p90"])
        s["dir"] = bool((s["med"] > p0) == (real > p0))
        s["move"] = (real - p0) / p0 * 100
    return s


def forecast_at(symbol, interval, end, samples, model, context, full=True, df=None):
    """Prognos fran candle nummer `end` (exklusive) i den stangda serien."""
    if df is None:
        df = closed(get_series(symbol, interval), interval)
    max_ctx = MODELS[model][1]
    context = max(64, min(int(context), max_ctx))
    if end is None or end > len(df):
        end = len(df)
    if end < 64:
        raise ValueError("for lite historik fore den tidpunkten")
    hist = df.iloc[max(0, end - context):end]
    step = pd.Timedelta(minutes=STEP_MIN[interval])
    fut = df.iloc[end:end + HORIZON]
    if len(fut) == HORIZON:
        y_ts = fut["timestamps"]
    else:
        last = hist["timestamps"].iloc[-1]
        y_ts = [last + step * (k + 1) for k in range(HORIZON)]
    t = time.time()
    paths = kronos_paths(model, hist, y_ts, samples)
    elapsed = time.time() - t
    p0 = float(hist["close"].iloc[-1])
    base = baseline_paths(hist["close"].values, samples, seed=end)
    real = float(fut["close"].iloc[-1]) if len(fut) == HORIZON else None
    t0 = int(hist["timestamps"].iloc[-1].timestamp() * 1000)
    out = {"symbol": symbol, "interval": interval, "step_ms": STEP_MIN[interval] * 60000,
           "label": label_of(symbol), "model": "test" if MOCK else model, "samples": samples, "context": len(hist),
           "elapsed": round(elapsed, 2), "t0": t0, "p0": p0, "end": end,
           "k": summarize(paths, p0, real), "b": summarize(base, p0, real),
           "times": [int(pd.Timestamp(x).timestamp() * 1000) for x in y_ts]}
    if full:
        out["paths"] = [[round(v, 6) for v in p] for p in paths]
        out["base"] = [[round(v, 6) for v in p] for p in base]
    else:
        out["med"] = [float(np.median([p[k] for p in paths])) for k in range(HORIZON)]
    if real is not None:
        out["real"] = real
    return out


# ---------------------------------------------------------------- sparade live-prognoser
def pred_file():
    return os.path.join(RESULT_DIR, "prognoser-test.json" if MOCK else "prognoser.json")


def read_json(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return default


def write_json(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f)
    os.replace(tmp, path)


def save_prediction(r):
    rec = {"symbol": r["symbol"], "interval": r["interval"], "model": r["model"], "t0": r["t0"],
           "made": int(time.time() * 1000), "p0": r["p0"],
           "k": {k: r["k"][k] for k in ("med", "p10", "p90", "up", "n")},
           "b": {k: r["b"][k] for k in ("med", "p10", "p90")}}
    with file_lock:
        lst = read_json(pred_file(), [])
        if any(p["symbol"] == rec["symbol"] and p["interval"] == rec["interval"]
               and p["model"] == rec["model"] and p["t0"] == rec["t0"] for p in lst):
            return
        lst.append(rec)
        write_json(pred_file(), lst[-3000:])


def live_results(symbol, interval):
    lst = [p for p in read_json(pred_file(), []) if p["symbol"] == symbol and p["interval"] == interval]
    items = []
    if lst:
        df = closed(get_series(symbol, interval), interval)
        tmap = {int(t.timestamp() * 1000): i for i, t in enumerate(df["timestamps"])}
        for p in lst:
            it = dict(p)
            i = tmap.get(p["t0"])
            if i is not None and i + HORIZON < len(df):
                real = float(df["close"].iloc[i + HORIZON])
                it["real"] = real
                it["k_hit"] = p["k"]["p10"] <= real <= p["k"]["p90"]
                it["k_dir"] = (p["k"]["med"] > p["p0"]) == (real > p["p0"])
                it["b_hit"] = p["b"]["p10"] <= real <= p["b"]["p90"]
                it["b_dir"] = (p["b"]["med"] > p["p0"]) == (real > p["p0"])
            items.append(it)
    done = [i for i in items if "real" in i]
    sm = lambda key: sum(1 for i in done if i[key])
    return {"items": items[-40:], "done": len(done), "pending": len(items) - len(done),
            "k_hit": sm("k_hit"), "k_dir": sm("k_dir"), "b_hit": sm("b_hit"), "b_dir": sm("b_dir")}


# ---------------------------------------------------------------- jobb (prognos och backtest)
jobs = {}
jobs_lock = threading.Lock()


def new_job(kind):
    jid = f"{int(time.time() * 1000)}-{random.randint(1000, 9999)}"
    with jobs_lock:
        for k in [k for k, v in jobs.items() if time.time() - v["t"] > 6 * 3600]:
            del jobs[k]
        jobs[jid] = {"t": time.time(), "kind": kind, "status": "running", "result": None, "error": None,
                     "progress": {"k": 0, "n": 1}, "cancel": False}
    return jid


def run_job(jid, fn):
    def work():
        try:
            res = fn(jobs[jid])
            jobs[jid].update(status="cancelled" if jobs[jid]["cancel"] else "done", result=res)
        except Exception as e:
            log(f"  FEL: {e}")
            jobs[jid].update(status="error", error=str(e))
    threading.Thread(target=work, daemon=True).start()
    return jid


def backtest(job, symbol, interval, n, samples, model, context):
    df = closed(get_series(symbol, interval), interval)
    max_n = max(1, (len(df) - 64) // HORIZON - 1)
    n = min(n, max_n)
    job["progress"] = {"k": 0, "n": n, "elapsed": 0, "eta": None}
    rows = []
    t_start = time.time()
    # jamnt utspridda tidpunkter over hela historiken (aldrig overlappande)
    space = max(HORIZON, (len(df) - HORIZON - 64) // n)
    ends = sorted({len(df) - HORIZON - i * space for i in range(n)})
    ends = [e for e in ends if e >= 64]
    job["progress"]["n"] = len(ends)
    for k, end in enumerate(ends, 1):
        if job["cancel"]:
            break
        r = forecast_at(symbol, interval, end, samples, model, context, full=False, df=df)
        rows.append({"t0": r["t0"], "p0": r["p0"], "real": r["real"], "end": end, "times": r["times"],
                     "med": r["med"], "k": r["k"], "b": r["b"]})
        el = time.time() - t_start
        job["progress"] = {"k": k, "n": len(ends), "elapsed": round(el, 1),
                           "eta": round(el / k * (len(ends) - k), 1)}
        job["partial"] = rows
    res = {"symbol": symbol, "interval": interval, "model": "test" if MOCK else model, "samples": samples,
           "context": context, "rows": rows, "seconds": round(time.time() - t_start, 1),
           "date": int(time.time() * 1000)}
    if rows and not job["cancel"]:
        with file_lock:
            runs = read_json(night_file(), [])
            slim = [{k: v for k, v in r.items() if k not in ("times", "med")} for r in rows]
            runs.append({**res, "rows": slim, "rounds": len(rows), "planned": len(ends), "source": "app"})
            write_json(night_file(), runs[-60:])
    return res


# ---------------------------------------------------------------- nattkorning
def keep_awake(on):
    try:
        import ctypes
        ctypes.windll.kernel32.SetThreadExecutionState(0x80000001 if on else 0x80000000)
    except Exception:
        pass


def night_file():
    return os.path.join(RESULT_DIR, "natt-test.json" if MOCK else "natt.json")


def run_night(symbols, intervals, rounds, samples, model, context=512):
    keep_awake(True)
    try:
        for sym in symbols:
            for iv in intervals:
                log(f"\n== Nattkorning {sym} {iv}: {rounds} backtest med {model}, {samples} vagar ==")
                job = {"cancel": False, "progress": {}}
                th = threading.Thread(target=lambda: job.update(res=backtest(job, sym, iv, rounds, samples,
                                                                               model, context)), daemon=True)
                th.start()
                last = -1
                while th.is_alive():
                    th.join(5)
                    p = job.get("progress", {})
                    if p.get("k", 0) != last and p.get("k"):
                        last = p["k"]
                        rows = job.get("partial", [])
                        kd = sum(r["k"]["dir"] for r in rows); bd = sum(r["b"]["dir"] for r in rows)
                        log(f"  [{p['k']}/{p['n']}] riktning ratt: Kronos {kd}/{len(rows)}, "
                            f"slump {bd}/{len(rows)} | kvar ca {(p.get('eta') or 0) / 60:.0f} min")
        log("\nNattkorningen ar klar. Oppna dashboarden for att se resultatet.")
    finally:
        keep_awake(False)


# ---------------------------------------------------------------- nyheter
NEWS_URLS = ["https://nfs.faireconomy.media/ff_calendar_thisweek.json",
             "https://nfs.faireconomy.media/ff_calendar_nextweek.json"]
NEWS_FILE = os.path.join(DATA_DIR, "news_cache.json")
news_state = {"t": 0, "items": None, "error": None}


def _mock_news():
    now = int(time.time() // 3600 * 3600)
    names = [("Non-Farm Employment Change", "High"), ("CPI m/m", "High"), ("FOMC Member Speaks", "Medium"),
             ("Unemployment Claims", "Medium"), ("Crude Oil Inventories", "Low"), ("Building Permits", "Low"),
             ("Federal Funds Rate", "High"), ("ISM Manufacturing PMI", "Medium")]
    out = [{"t": (now + k * 3600) * 1000, "title": names[i % len(names)][0], "country": "USD",
            "impact": names[i % len(names)][1], "forecast": "0.3%", "previous": "0.2%"}
           for i, k in enumerate(range(-160, 60, 7))]
    out.append({"t": (now + 600) * 1000, "title": "Core PCE Price Index m/m", "country": "USD",
                "impact": "High", "forecast": "0.2%", "previous": "0.3%"})
    out.append({"t": (now - 20 * 3600) * 1000, "title": "German ZEW Sentiment", "country": "EUR",
                "impact": "Medium", "forecast": "", "previous": "-1.2"})
    return out


def get_news():
    if news_state["items"] is not None and time.time() - news_state["t"] < 1800:
        return news_state
    items = {(e["t"], e["title"], e["country"]): e for e in read_json(NEWS_FILE, [])}
    err, got = None, False
    for url in NEWS_URLS:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 kronos-dashboard"})
            with urllib.request.urlopen(req, timeout=15) as r:
                raw = json.loads(r.read().decode("utf-8"))
            for e in raw:
                ts = pd.Timestamp(e["date"])
                ts = ts.tz_convert("UTC") if ts.tzinfo else ts.tz_localize("UTC")
                ev = {"t": int(ts.timestamp() * 1000), "title": str(e.get("title", "")),
                      "country": str(e.get("country", "")), "impact": str(e.get("impact", "")),
                      "forecast": str(e.get("forecast") or ""), "previous": str(e.get("previous") or "")}
                items[(ev["t"], ev["title"], ev["country"])] = ev
            got = True
        except Exception as ex:
            err = str(ex)
    if not got and MOCK:
        for ev in _mock_news():
            items[(ev["t"], ev["title"], ev["country"])] = ev
    cutoff = (time.time() - 365 * 86400) * 1000
    lst = sorted((e for e in items.values() if e["t"] >= cutoff), key=lambda e: e["t"])
    if got:
        try:
            write_json(NEWS_FILE, lst)
        except Exception:
            pass
    news_state.update(t=time.time(), items=lst, error=None if got else err)
    log(f"  nyheter: {len(lst)} st" + ("" if got else f" (kunde inte uppdatera: {err})"))
    return news_state


# ---------------------------------------------------------------- server
def lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return None


SERVER_INFO = {}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        web = os.path.join(HERE, "web")
        super().__init__(*a, directory=web if os.path.isdir(web) else HERE, **k)

    def log_message(self, fmt, *args):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_POST(self):
        u = urllib.parse.urlparse(self.path)
        q = urllib.parse.parse_qs(u.query)
        try:
            if u.path != "/api/state":
                return self._json({"error": "okand adress"}, 404)
            key = q.get("key", [""])[0]
            if key not in STATE_KEYS:
                raise ValueError("okand nyckel")
            n = int(self.headers.get("Content-Length") or 0)
            if n > 20 * 1024 * 1024:
                raise ValueError("for stort")
            obj = json.loads(self.rfile.read(n).decode("utf-8") or "null")
            with file_lock:
                write_json(os.path.join(RESULT_DIR, f"{'test-' if MOCK else ''}{key}.json"), obj)
            self._json({"ok": True})
        except Exception as e:
            self._json({"error": str(e)}, 400)

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        q = urllib.parse.parse_qs(u.query)
        arg = lambda k, d: q.get(k, [d])[0]
        try:
            if u.path == "/api/info":
                return self._json({"version": VERSION, "mock": MOCK, "models": list(MODELS),
                                   "loaded": list(predictors), **SERVER_INFO})
            if u.path == "/api/news":
                st = get_news()
                return self._json({"items": st["items"], "error": st["error"]})
            if u.path == "/api/quotes":
                if arg("symbols", ""):
                    return self._json({"quotes": quotes_for(arg("symbols", "").split(","))})
                return self._json({"quotes": quotes()})
            if u.path == "/api/search":
                return self._json({"results": search_symbols(arg("q", ""))})
            if u.path == "/api/natt":
                return self._json({"runs": read_json(night_file(), [])[-20:]})
            if u.path == "/api/state":
                key = arg("key", "")
                if key not in STATE_KEYS:
                    raise ValueError("okand nyckel")
                return self._json({"value": read_json(
                    os.path.join(RESULT_DIR, f"{'test-' if MOCK else ''}{key}.json"), None)})
            if u.path == "/api/job":
                jb = jobs.get(arg("id", ""))
                if not jb:
                    raise ValueError("okant jobb")
                out = {"status": jb["status"], "error": jb["error"], "progress": jb["progress"],
                       "seconds": round(time.time() - jb["t"], 1)}
                if jb["status"] != "running":
                    out["result"] = jb["result"]
                elif arg("partial", "0") == "1":
                    out["partial"] = jb.get("partial", [])[int(arg("from", "0") or 0):]
                return self._json(out)
            if u.path == "/api/cancel":
                jb = jobs.get(arg("id", ""))
                if jb:
                    jb["cancel"] = True
                return self._json({"ok": True})
            if not u.path.startswith("/api/"):
                return super().do_GET()

            symbol = arg("symbol", "NQ")
            if symbol.upper() in YAHOO:
                symbol = symbol.upper()
            interval = arg("interval", "1h")
            if not valid_symbol(symbol):
                raise ValueError("okand marknad")
            if interval not in STEP_MIN:
                raise ValueError("ogiltig tidsram")
            if u.path == "/api/candles":
                df = get_series(symbol, interval)
                since = int(arg("since", "0") or 0)
                if since:
                    df = df[to_ms(df["timestamps"]) >= since]
                return self._json({"symbol": symbol, "interval": interval, "step_ms": STEP_MIN[interval] * 60000,
                                   **candles_json(df)})
            if u.path == "/api/live":
                return self._json(live_results(symbol, interval))
            model = arg("model", "Kronos-mini")
            if model not in MODELS:
                raise ValueError("okand modell")
            samples = max(1, min(200, int(arg("samples", "20"))))
            context = int(arg("context", "512"))
            if u.path == "/api/forecast":
                end_t = int(arg("end", "0") or 0)

                def job_fc(job):
                    df = closed(get_series(symbol, interval), interval)
                    end = None
                    if end_t:
                        end = int((to_ms(df["timestamps"]) <= end_t).sum())
                    r = forecast_at(symbol, interval, end, samples, model, context)
                    if r.get("real") is None and end is None:
                        save_prediction(r)
                    return r
                jid = new_job("forecast")
                log(f"  prognos {symbol} {interval} {model} vagar={samples} kontext={context}")
                return self._json({"job": run_job(jid, job_fc)})
            if u.path == "/api/backtest":
                n = max(1, min(200, int(arg("n", "10"))))
                jid = new_job("backtest")
                log(f"  backtest {symbol} {interval} {model} x{n}")
                return self._json({"job": run_job(jid, lambda job: backtest(job, symbol, interval, n, samples,
                                                                          model, context))})
            self._json({"error": "okand adress"}, 404)
        except Exception as e:
            log(f"  FEL: {e}")
            self._json({"error": str(e)}, 500)

    def _json(self, obj, code=200):
        data = json.dumps(obj, separators=(",", ":")).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def main():
    global MOCK, DEVICE
    ap = argparse.ArgumentParser()
    ap.add_argument("--mock", action="store_true", help="testlage med pahittad data")
    ap.add_argument("--model", default="Kronos-mini", choices=list(MODELS))
    ap.add_argument("--device", default="auto", help="auto, cpu eller cuda:0")
    ap.add_argument("--port", type=int, default=8000)
    ap.add_argument("--host", default="127.0.0.1", help="0.0.0.0 = nas fran telefonen pa samma wifi")
    ap.add_argument("--natt", action="store_true", help="kor manga backtest och spara resultatet")
    ap.add_argument("--rundor", type=int, default=50)
    ap.add_argument("--vagar", type=int, default=20)
    ap.add_argument("--tidsram", default="1h", help="t.ex. 1h eller 15m,1h,4h")
    ap.add_argument("--marknad", default="XAUUSD,NQ,ES")
    ap.add_argument("--no-browser", action="store_true")
    ap.add_argument("--forladda", action="store_true", help="ladda ned modellen och avsluta")
    a = ap.parse_args()
    MOCK, DEVICE = a.mock, a.device
    log(f"Kronos Forecast {VERSION}" + ("  (TESTLAGE - pahittad data)" if MOCK else ""))

    if a.forladda:
        get_predictor("Kronos-mini")
        return
    if a.natt:
        syms = [s.strip().upper() for s in a.marknad.split(",") if s.strip().upper() in YAHOO]
        ivs = [s.strip() for s in a.tidsram.split(",") if s.strip() in STEP_MIN]
        get_predictor(a.model)
        run_night(syms or list(YAHOO), ivs or ["1h"], a.rundor, a.vagar, a.model)
        return

    get_predictor(a.model)
    port = int(os.environ.get("PORT", a.port))
    srv = ThreadingHTTPServer((a.host, port), Handler)
    SERVER_INFO["port"] = port
    if a.host == "0.0.0.0":
        ip = lan_ip()
        if ip:
            SERVER_INFO["mobile_url"] = f"http://{ip}:{port}"
    log(f"\n  Dashboard: http://localhost:{port}")
    if SERVER_INFO.get("mobile_url"):
        log(f"  Pa mobilen (samma wifi): {SERVER_INFO['mobile_url']}")
    log("  Stang det har fonstret for att avsluta.\n")
    if not a.no_browser:
        try:
            import webbrowser
            webbrowser.open(f"http://localhost:{port}")
        except Exception:
            pass
    srv.serve_forever()


if __name__ == "__main__":
    main()
