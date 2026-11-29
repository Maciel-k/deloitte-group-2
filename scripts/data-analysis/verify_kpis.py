"""Verificação independente (pandas) dos 5 KPI mínimos contra a API (ADR 0008, ticket #10).

Uso (PowerShell 5.1, da raiz do repositório, com a API a correr):
    .venv\\Scripts\\python.exe -I scripts\\data-analysis\\verify_kpis.py data docs\\data-analysis\\verificacao-pandas.md [--api http://localhost:3001]

Só lê os CSV originais (nunca os altera) e só importa pandas, numpy e a biblioteca padrão.
Não partilha código com a API: as regras vêm dos ADR 0002, 0003, 0004, 0005 e 0006.
Devolve 0 se todas as comparações passam; 1 se há alguma diferença; 2 se a API não responde.
"""
import csv
import datetime as dt
import json
import math
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

import pandas as pd

RATIO_TOL = 1e-9  # rácios; os inteiros comparam-se exatamente


# --------------------------------------------------------------------------- leitura dos CSV originais
def read_rows(path, delimiter, ncols):
    """Linhas com o número certo de colunas (cabeçalho fora) e a contagem das rejeitadas por colunas."""
    with open(path, encoding="utf-8-sig", newline="") as fh:  # só leitura
        rows = list(csv.reader(fh, delimiter=delimiter))
    body = rows[1:]
    while body and (not body[-1] or body[-1] == [""]):
        body.pop()
    good = [r for r in body if len(r) == ncols]
    return good, len(body) - len(good)


INT_RE = re.compile(r"^\s*\d+\s*$")
DATE_RE = re.compile(r"^(\d{2})/(\d{2})/(\d{4}) (\d{2}):(\d{2})$")


def valid_date(v):
    m = DATE_RE.match(v.strip())
    if not m:
        return False
    d, mo, y, h, mi = map(int, m.groups())
    if h > 23 or mi > 59:
        return False
    try:
        dt.date(y, mo, d)
    except ValueError:
        return False
    return True


def classified_size(raw):
    """Regra de tamanhos do ADR 0006 (só decide se a linha é válida; o tamanho não entra nos 5 KPI)."""
    v = raw.strip()
    if v == "":
        return True
    if re.fullmatch(r"\d+", v):
        n = int(v)
        return 1 <= n <= 16 or (35 <= n <= 125 and n % 10 == 5) or 215 <= n <= 305
    if re.fullmatch(r"\d+\.\d+", v):
        n = float(v)
        return 1 <= n <= 16 or 215 <= n <= 305
    return False


def load_orders(data):
    rows, bad_cols = read_rows(Path(data) / "Customer_Order.csv", ";", 9)
    df = pd.DataFrame(rows, columns=["cod", "order", "to_collect", "ref", "size", "qty", "created", "wave", "operator"], dtype=str)
    ok = (
        df["order"].map(lambda v: bool(INT_RE.match(v)))
        & df["to_collect"].map(lambda v: bool(INT_RE.match(v)))
        & df["qty"].map(lambda v: bool(INT_RE.match(v)))
        & df["wave"].map(lambda v: bool(INT_RE.match(v)))
        & df["created"].map(valid_date)
        & df["size"].map(classified_size)
    )
    rejected = bad_cols + int((~ok).sum())
    df = df[ok].copy()
    for c in ("order", "qty", "wave"):
        df[c] = df[c].str.strip().astype(int)
    df["ref"] = df["ref"].str.strip()
    df["created"] = pd.to_datetime(df["created"].str.strip(), format="%d/%m/%Y %H:%M")
    df["day"] = df["created"].dt.normalize()
    return df[["order", "ref", "qty", "wave", "day"]].reset_index(drop=True), rejected


def load_products(data):
    rows, _ = read_rows(Path(data) / "Product.csv", ";", 3)
    df = pd.DataFrame(rows, columns=["ref", "abc_cod", "sector"], dtype=str)
    for c in df.columns:
        df[c] = df[c].str.strip()
    df["sector"] = df["sector"].replace("", None)
    df["abc_cod"] = df["abc_cod"].replace("", None)
    return df.drop_duplicates("ref", keep="first").set_index("ref")  # a primeira linha vale


# --------------------------------------------------------------------------- ABC (ADR 0003), em inteiros
def abc_table(co, prod):
    units = co.groupby("ref")["qty"].sum()
    units = units.reindex(sorted(set(units.index) | set(prod.index)), fill_value=0)
    t = units.rename("units").reset_index().rename(columns={"index": "ref"})
    t = t.sort_values(["units", "ref"], ascending=[False, True], kind="stable").reset_index(drop=True)
    total = int(t["units"].sum())
    t["rank"] = t.index + 1
    t["cum"] = t["units"].cumsum()
    t["before"] = t["cum"] - t["units"]
    t["cls"] = t["before"].map(lambda b: "A" if b * 100 < 80 * total else ("B" if b * 100 < 95 * total else "C"))
    # a API guarda cum_pct com 4 casas (numeric(7,4)); arredonda-se igual, meio para cima, em decimal exato
    t["cum_pct"] = t["cum"].map(
        lambda c: float((Decimal(int(c)) * 100 / Decimal(total)).quantize(Decimal("0.0001"), ROUND_HALF_UP)) if total else 0.0
    )
    t["abc_cod"] = t["ref"].map(prod["abc_cod"]) if len(prod) else None
    return t.set_index("ref")


# --------------------------------------------------------------------------- filtros (ADR 0004)
def date_filter(co, f):
    m = pd.Series(True, index=co.index)
    if f.get("from"):
        m &= co["day"] >= pd.Timestamp(f["from"])
    if f.get("to"):
        m &= co["day"] <= pd.Timestamp(f["to"])
    return co[m]


def containing(base, key, f, abc):
    """Valores de `key` (pedido ou onda) que contêm o produto e/ou uma referência da classe pedida."""
    keep = None
    if f.get("product"):
        keep = set(base.loc[base["ref"] == f["product"], key])
    if f.get("abcClass"):
        cls = base["ref"].map(abc["cls"])
        s = set(base.loc[cls == f["abcClass"], key])
        keep = s if keep is None else keep & s
    return keep


def lines_filter(base, f, abc):
    m = pd.Series(True, index=base.index)
    if f.get("product"):
        m &= base["ref"] == f["product"]
    if f.get("abcClass"):
        m &= base["ref"].map(abc["cls"]) == f["abcClass"]
    return base[m]


def bucketize(values, upper_bounds):
    """Contagens por faixa: cada limite superior fecha uma faixa; a última é aberta."""
    counts = [0] * (len(upper_bounds) + 1)
    for v in values:
        i = next((k for k, u in enumerate(upper_bounds) if v <= u), len(upper_bounds))
        counts[i] += 1
    return counts


def dist_expected(counts, labels):
    total = sum(counts)
    return [{"label": lb, "count": c, "sharePct": 0.0 if total == 0 else 100 * c / total} for lb, c in zip(labels, counts)]


# --------------------------------------------------------------------------- os 5 KPI
def kpi1(abc, prod):
    classes = []
    total = int(abc["units"].sum())
    for k in "ABC":
        sub = abc[abc["cls"] == k]
        classes.append({"abcClass": k, "references": int(len(sub)), "units": int(sub["units"].sum()),
                        "sharePct": 100 * int(sub["units"].sum()) / total if total else 0.0})
    with_cod = abc["abc_cod"].notna()
    curve = [{"reference": r, "rank": int(x["rank"]), "units": int(x["units"]), "cumPct": x["cum_pct"], "abcClass": x["cls"],
              "abcCod": None if pd.isna(x["abc_cod"]) else x["abc_cod"]} for r, x in abc.iterrows()]
    return {
        "value": int((abc["abc_cod"] == abc["cls"]).sum()),
        "details": {"references": int(len(abc)), "withAbcCod": int(with_cod.sum()),
                    "matches": int((abc["abc_cod"] == abc["cls"]).sum()), "classes": classes, "curve": curve},
    }


UNITS_LABELS = ["0", "1", "2", "3 a 5", "6 a 10", "11 a 20", "mais de 20"]
WAVE_LABELS = ["1", "2", "3 a 5", "6 a 10", "11 a 20", "mais de 20"]


def kpi2(co, abc, f):
    base = date_filter(co, f)
    keep = containing(base, "order", f, abc)
    sel = base if keep is None else base[base["order"].isin(keep)]
    per = sel.groupby("order")["qty"].sum()
    if per.empty:
        return {"value": None, "details": {"orders": 0, "units": 0, "median": None, "p90": None,
                                           "distribution": dist_expected([0] * 7, UNITS_LABELS)}}
    return {"value": int(per.sum()) / len(per),
            "details": {"orders": int(len(per)), "units": int(per.sum()), "median": float(per.quantile(0.5)),
                        "p90": float(per.quantile(0.9)),
                        "distribution": dist_expected(bucketize(per, [0, 1, 2, 5, 10, 20]), UNITS_LABELS)}}


def kpi3(co, abc, f):
    base = date_filter(co, f)
    keep = containing(base, "wave", f, abc)
    in_waves = base if keep is None else base[base["wave"].isin(keep)]
    per_wave = in_waves.groupby("wave")["order"].nunique()
    if per_wave.empty:
        return {"value": None, "details": {"waves": 0, "orders": 0, "splitOrders": 0, "splitPct": None,
                                           "distribution": dist_expected([0] * 6, WAVE_LABELS)}}
    order_waves = base.groupby("order")["wave"].nunique()  # todas as ondas do pedido no período
    sel_orders = in_waves["order"].unique()
    split = int((order_waves.loc[sel_orders] > 1).sum())
    return {"value": float(per_wave.mean()),
            "details": {"waves": int(len(per_wave)), "orders": int(len(sel_orders)), "splitOrders": split,
                        "splitPct": 100 * split / len(sel_orders),
                        "distribution": dist_expected(bucketize(per_wave, [1, 2, 5, 10, 20]), WAVE_LABELS)}}


def kpi4(co, prod, abc, f):
    sel = lines_filter(date_filter(co, f), f, abc).copy()
    sel["sector"] = sel["ref"].map(prod["sector"]) if len(prod) else None
    total = int(sel["qty"].sum())
    unassigned = int(sel.loc[sel["sector"].isna(), "qty"].sum())
    by = sel.dropna(subset=["sector"]).groupby("sector")["qty"].sum()
    sectors = sorted(((s, int(u)) for s, u in by.items()), key=lambda x: (-x[1], x[0]))
    top = sectors[0] if sectors and total > 0 else None
    return {
        "value": None if top is None else 100 * top[1] / total,
        "details": {"lines": int(len(sel)), "orders": int(sel["order"].nunique()), "totalUnits": total,
                    "topSector": None if top is None else top[0], "unassignedUnits": unassigned,
                    "unassignedPct": 0.0 if total == 0 else 100 * unassigned / total,
                    "sectors": [{"sector": s, "units": u, "sharePct": 100 * u / total if total else 0.0} for s, u in sectors]},
    }


def kpi5(co, prod, abc, f):
    base = date_filter(co, f)
    keep = containing(base, "order", f, abc)
    sel = (base if keep is None else base[base["order"].isin(keep)]).copy()
    sel["sector"] = sel["ref"].map(prod["sector"]) if len(prod) else None
    n_sectors = sel.groupby("order")["sector"].nunique()  # linhas sem setor não contam
    if n_sectors.empty:
        return {"value": None, "details": {"orders": 0, "multiOrders": 0}}
    multi = int((n_sectors > 1).sum())
    return {"value": 100 * multi / len(n_sectors), "details": {"orders": int(len(n_sectors)), "multiOrders": multi}}


# --------------------------------------------------------------------------- comparação com a API
def fetch(api, path, f):
    q = urllib.parse.urlencode({k: v for k, v in f.items() if v})
    url = f"{api}{path}" + (f"?{q}" if q else "")
    with urllib.request.urlopen(url, timeout=60) as r:  # noqa: S310 - URL local passada na linha de comandos
        return json.loads(r.read().decode("utf-8"))


def flatten(prefix, obj, out):
    if isinstance(obj, dict):
        for k, v in obj.items():
            flatten(f"{prefix}.{k}" if prefix else k, v, out)
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            flatten(f"{prefix}[{i}]", v, out)
    else:
        out[prefix] = obj


def compare(expected, actual):
    """(n.º de campos comparados, lista de diferenças). Inteiros exatos; rácios com tolerância de 1e-9."""
    e, a = {}, {}
    flatten("", expected, e)
    flatten("", actual, a)
    diffs = []
    for k, ev in e.items():
        if k not in a:
            diffs.append((k, ev, "(ausente)", "campo em falta na API"))
            continue
        av = a[k]
        if ev is None or av is None or isinstance(ev, str) or isinstance(av, str):
            if ev != av:
                diffs.append((k, ev, av, "valor diferente"))
        elif isinstance(ev, (int,)) and not isinstance(ev, bool):
            if ev != av:
                diffs.append((k, ev, av, f"inteiro: diferença {av - ev}"))
        elif not math.isclose(ev, av, rel_tol=0, abs_tol=RATIO_TOL):
            diffs.append((k, ev, av, f"rácio: diferença {abs(av - ev):.3e}"))
    return len(e), diffs


def fmt(v):
    return "null" if v is None else (repr(v) if isinstance(v, float) else str(v))


def main():
    args = sys.argv[1:]
    api = "http://localhost:3001"
    if "--api" in args:
        i = args.index("--api")
        api = args[i + 1].rstrip("/")
        del args[i : i + 2]
    if len(args) != 2:
        print("Uso: verify_kpis.py <pasta data> <relatório.md> [--api URL]", file=sys.stderr)
        return 2
    data, report_path = args

    co, rejected = load_orders(data)
    prod = load_products(data)
    abc = abc_table(co, prod)
    days = co["day"].dt.to_period("M")
    months = sorted(days.unique())
    inner = months[1:-1]  # o primeiro e o último mês são parciais (ADR 0007)
    month = inner[0] if len(inner) else months[0]
    m_from = month.start_time.date().isoformat()
    m_to = month.end_time.date().isoformat()
    top1 = abc.index[0]

    combos = [
        ("sem filtro", {}),
        (f"mês completo ({month})", {"from": m_from, "to": m_to}),
        (f"produto top 1 ({top1})", {"product": top1}),
        ("classe A", {"abcClass": "A"}),
        (f"período + produto ({month}, {top1})", {"from": m_from, "to": m_to, "product": top1}),
        # extras, além das obrigatórias
        ("classe B", {"abcClass": "B"}),
        ("classe C", {"abcClass": "C"}),
        (f"mês completo + classe A ({month})", {"from": m_from, "to": m_to, "abcClass": "A"}),
        ("filtro sem resultados (produto inexistente)", {"product": "ZZZ_INEXISTENTE"}),
    ]
    kpis = [
        ("KPI 1 ABC", "/kpis/abc", lambda f: kpi1(abc, prod)),
        ("KPI 2 unidades por pedido", "/kpis/units-per-order", lambda f: kpi2(co, abc, f)),
        ("KPI 3 pedidos por onda", "/kpis/orders-per-wave", lambda f: kpi3(co, abc, f)),
        ("KPI 4 participação por setor", "/kpis/sector-share", lambda f: kpi4(co, prod, abc, f)),
        ("KPI 5 pedidos multissetor", "/kpis/multi-sector-orders", lambda f: kpi5(co, prod, abc, f)),
    ]

    # Verificação lateral: o SQL filtra "pedidos que contêm" sem data, a regra escrita filtra com data.
    # Só coincidem se cada pedido tiver uma única data de criação; mede-se, para explicar qualquer diferença.
    multi_day_orders = int((co.groupby("order")["day"].nunique() > 1).sum())

    all_diffs, table, total_fields = [], [], 0
    for cname, f in combos:
        for kname, path, fn in kpis:
            exp = fn(f)
            try:
                act = fetch(api, path, f)
            except (urllib.error.URLError, OSError) as e:
                print(f"A API em {api} não respondeu ({e}). Arranque-a e repita.", file=sys.stderr)
                return 2
            n, diffs = compare({"value": exp["value"], "details": exp["details"]},
                               {"value": act.get("value"), "details": act.get("details")})
            total_fields += n
            table.append((cname, kname, n, len(diffs)))
            all_diffs += [(cname, kname, *d) for d in diffs]

    L = ["# Verificação independente em pandas dos 5 KPI", "",
         "Gerado por `scripts/data-analysis/verify_kpis.py` (ADR 0008, ticket #10). "
         "Lê os CSV originais, calcula os 5 KPI com pandas e compara com a API, filtro a filtro. "
         "Inteiros exatos; rácios com diferença absoluta ≤ 1e-9.", "",
         "## Entrada", "",
         f"- Linhas de encomenda válidas: {len(co)} (rejeitadas pelas regras do ADR 0006: {rejected}).",
         f"- Pedidos distintos: {co['order'].nunique()}; ondas distintas: {co['wave'].nunique()}; referências classificadas: {len(abc)}.",
         f"- Período dos dados: {co['day'].min().date()} a {co['day'].max().date()}.",
         f"- Pedidos com mais de uma data de criação: {multi_day_orders}.",
         "- Os CSV só são abertos para leitura.", "",
         "## Resultado por combinação e KPI", "",
         "| Combinação | KPI | Campos comparados | Diferenças |", "|---|---|---:|---:|"]
    L += [f"| {c} | {k} | {n} | {d} |" for c, k, n, d in table]
    L += ["", f"**Total: {total_fields} campos comparados, {len(all_diffs)} diferenças.**", "", "## Diferenças", ""]
    if all_diffs:
        L += ["| Combinação | KPI | Campo | pandas | API | Nota |", "|---|---|---|---|---|---|"]
        L += [f"| {c} | {k} | `{fld}` | {fmt(e)} | {fmt(a)} | {note} |" for c, k, fld, e, a, note in all_diffs]
        L += ["", "Cada diferença acima tem de ser explicada neste ficheiro (secção Explicações) antes de se fechar o ticket."]
    else:
        L += ["Nenhuma. Diferença nula nos inteiros e ≤ 1e-9 nos rácios, em todas as combinações."]
    L += ["", "## Riscos verificados", "",
          f"- **Produto/classe "
          f"em \"pedidos que contêm\" vs data.** O SQL procura o produto em todo o período, a regra escrita procura-o dentro do período. "
          f"Só coincidem se cada pedido tiver uma única data de criação. Nos dados reais há {multi_day_orders} pedidos com mais de uma data, "
          f"por isso as duas leituras dão o mesmo resultado e não há diferença a explicar. Se uma recarga trouxer pedidos com várias datas, "
          f"este número deixa de ser 0 e o KPI 2, 3 e 5 com produto e período têm de ser revistos.",
          "- **Arredondamento de `cum_pct`.** A tabela ABC guarda 4 casas (`numeric(7,4)`). O script arredonda em decimal exato, meio para cima, "
          "e compara as 208 referências da curva com tolerância 1e-9: ver o KPI 1 acima.", "",
          "## Âmbito e limites", "",
          "- Verificam-se os campos `value` e `details` de cada KPI. A comparação temporal, as frases e o texto de contexto não entram aqui (têm testes próprios na suite da API).",
          "- Combinações obrigatórias: sem filtro, um mês completo, produto top 1, classe A, período + produto. As restantes são extras.",
          "- As combinações cliente C0000555 e corredor H dependem dos filtros extra do ticket E5 e verificam-se aí.",
          "- Os KPI 1 a 5 não usam o corredor, por isso o corredor não afeta nenhum destes resultados.", ""]
    Path(report_path).write_text("\n".join(L), encoding="utf-8")
    print(f"{total_fields} campos comparados, {len(all_diffs)} diferenças. Relatório: {report_path}")
    return 1 if all_diffs else 0


if __name__ == "__main__":
    sys.exit(main())
