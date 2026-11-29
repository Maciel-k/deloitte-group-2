"""Verificação independente (pandas) das afirmações da ronda 1. Uso: python -I verify_round1.py <pasta data>"""
import sys, os
import pandas as pd

d = sys.argv[1]
rd = lambda f, **k: pd.read_csv(os.path.join(d, f), dtype=str, encoding="utf-8-sig", **k)
co = rd("Customer_Order.csv", sep=";")
pw = rd("Picking_Wave.csv", sep=";")
sl = rd("Storage_Location.csv", sep=",")
co["q"] = co["quantity (units)"].astype(int)
pw["loc"] = pw["locations"].str.strip()
pw["corr"] = pw["loc"].str[0]
pw["size"] = pw["Size (US)"].str.strip()

# 1) top 50 por unidades encomendadas -> localizações e corredores distintos no picking
vol = co.groupby("Reference")["q"].sum().sort_values(ascending=False)
top = vol.head(50).index
g = pw[pw["reference"].isin(top)].groupby("reference")
print("top50 com picks:", g.ngroups)
for nome, sub in (("todas as localizações", pw), ("só localizações do layout", pw[pw["loc"].isin(sl["originalLocation"])])):
    gg = sub[sub["reference"].isin(top)].groupby("reference")
    print(f"[{nome}] mediana localizações:", gg["loc"].nunique().median(), "| mediana corredores:", gg["corr"].nunique().median())

# 2) nível z
z = sl.set_index("originalLocation")["z"].astype(int)
print("localizações z>=3:", round((z >= 3).mean() * 100, 1), "%")
pw["z"] = pw["loc"].map(z)
print("picks por z:", pw["z"].value_counts(dropna=False).sort_index().to_dict())

# 3) ondas com >1 corredor (só localizações do layout / todas)
for nome, sub in (("todas", pw), ("layout", pw[pw["z"].notna()])):
    n = sub.groupby("waveNumber")["corr"].nunique()
    print(f"ondas >1 corredor [{nome}]: {round((n > 1).mean() * 100, 1)} % de {len(n)} | mediana {n.median()}")

# 4) chaves (onda, ref, tamanho) partilhadas por mais de um pedido (tamanho das encomendas normalizado)
def norm(s):
    s = s.strip()
    if s.isdigit() and 50 <= int(s) <= 139:
        return str(int(s) / 10).rstrip("0").rstrip(".") if int(s) % 10 else str(int(s) // 10)
    return s
co["size"] = co["Size (US)"].fillna("").map(norm)
k = co.groupby(["waveNumber", "Reference", "size"])["orderNumber"].nunique()
print("chaves nas encomendas:", len(k), "| partilhadas por >1 pedido:", round((k > 1).mean() * 100, 2), "%")
print("exemplo tamanhos picking:", sorted(pw["size"].unique())[:8], "| encomendas (norm):", sorted(co["size"].unique())[:8])
