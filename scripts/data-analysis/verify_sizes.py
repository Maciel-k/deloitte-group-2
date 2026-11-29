"""Valores distintos de Size (US) e teste da regra de normalização. Uso: python -I verify_sizes.py <pasta data>"""
import sys, os, re
import pandas as pd

d = sys.argv[1]
rd = lambda f: pd.read_csv(os.path.join(d, f), sep=";", dtype=str, encoding="utf-8-sig", keep_default_na=False)

def classify(raw):
    s = raw.strip()
    if s == "":
        return ("vazio", None)
    if re.fullmatch(r"\d+", s):
        n = int(s)
        if 1 <= n <= 16:
            return ("inteiro", float(n))
        if n % 10 == 5 and 35 <= n <= 125:
            return ("meio_sem_ponto", n / 10)
        if 215 <= n <= 305:
            return ("escala_nao_us", None)
        return ("NAO_CLASSIFICADO", None)
    if re.fullmatch(r"\d+\.\d+", s):
        v = float(s)
        if 1 <= v <= 16 and (v * 2) % 1 == 0:
            return ("decimal_com_ponto", v)
        if 215 <= v <= 305:
            return ("escala_nao_us", None)
        return ("NAO_CLASSIFICADO", None)
    return ("NAO_CLASSIFICADO", None)

for nome, f, col in (("Customer_Order", "Customer_Order.csv", "Size (US)"), ("Picking_Wave", "Picking_Wave.csv", "Size (US)")):
    s = rd(f)[col]
    vc = s.value_counts()
    print(f"\n== {nome}: {len(vc)} valores distintos, {len(s)} linhas")
    print("distintos:", sorted(vc.index, key=lambda x: (not x.strip().replace('.', '', 1).isdigit(), float(x) if x.strip().replace('.', '', 1).isdigit() else 0)))
    cls = vc.rename_axis("raw").reset_index(name="n")
    cls["classe"] = cls["raw"].map(lambda x: classify(x)[0])
    print(cls.groupby("classe")["n"].agg(["count", "sum"]).rename(columns={"count": "valores", "sum": "linhas"}))
    bad = cls[cls["classe"] == "NAO_CLASSIFICADO"]
    print("não classificados:", bad.to_dict("records"))
    meio = cls[cls["classe"] == "meio_sem_ponto"]
    print("meios sem ponto:", sorted(meio["raw"].tolist(), key=int))
