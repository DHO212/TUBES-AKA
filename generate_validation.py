#!/usr/bin/env python3
"""Generate accounts.json + validation.json untuk halaman laporan TUBES AKA.

Semua angka diturunkan dari dataset asli facebook/0.feat. Tidak ada angka yang
diketik tangan:

  accounts.json   -- posisi fitur aktif seluruh akun ego 0, untuk penghitung browser
  validation.json -- sapuan 190 pasangan dua representasi + contoh kasus

Jalankan ulang setiap kali dataset berubah:
    python3 generate_validation.py
"""
import json
import os
import sys

BASE = os.path.dirname(os.path.abspath(__file__))
FEAT = os.path.join(BASE, "facebook", "0.feat")
OUTDIR = os.path.expanduser("~/kerja/tubes-pages")
OUT_ACCOUNTS = os.path.join(OUTDIR, "accounts.json")
OUT_VALID = os.path.join(OUTDIR, "validation.json")


def baca_akun(path):
    """Baca .feat -> {id: [0/1, ...]} dengan urutan id menaik."""
    akun = {}
    with open(path, "r", encoding="utf-8", errors="replace") as fh:
        for baris in fh:
            bagian = baris.split()
            if not bagian:
                continue
            akun[int(bagian[0])] = [int(x) for x in bagian[1:]]
    return akun


def posisi_aktif(vektor, n=None):
    """Posisi indeks (0-based) yang nilainya != 0, dipotong/diulang sampai N."""
    dim = len(vektor)
    batas = dim if n is None else n
    return [i for i in range(batas) if vektor[i % dim] != 0]


def mentah(vektor, n=None):
    """Vektor biner mentah (0/1) dipotong/diulang sampai N."""
    dim = len(vektor)
    batas = dim if n is None else n
    return [vektor[i % dim] for i in range(batas)]


def lcs(a, b):
    """LCS iteratif O(m*n), memori O(n)."""
    m, n = len(a), len(b)
    if not m or not n:
        return 0
    prev = [0] * (n + 1)
    curr = [0] * (n + 1)
    for i in range(1, m + 1):
        ai = a[i - 1]
        for j in range(1, n + 1):
            if ai == b[j - 1]:
                curr[j] = prev[j - 1] + 1
            else:
                curr[j] = prev[j] if prev[j] > curr[j - 1] else curr[j - 1]
        prev, curr = curr, prev
    return prev[n]


def dice(l, na, nb):
    return 0.0 if na + nb == 0 else 2.0 * l / (na + nb) * 100.0


def jaccard(a, b):
    sa, sb = set(a), set(b)
    union = sa | sb
    return 0.0 if not union else len(sa & sb) / len(union) * 100.0


def median(xs):
    s = sorted(xs)
    n = len(s)
    if not n:
        return 0.0
    return s[n // 2] if n % 2 else (s[n // 2 - 1] + s[n // 2]) / 2.0


def main():
    akun = baca_akun(FEAT)
    ids = sorted(akun)
    dim = len(akun[ids[0]])
    print(f"akun dibaca : {len(ids)}")
    print(f"dimensi     : {dim}")

    # ---------- accounts.json: semua akun, posisi fitur aktif ----------
    daftar = []
    for nid in ids:
        pos = posisi_aktif(akun[nid])
        daftar.append({"id": nid, "active": len(pos), "pos": pos})
    dok_akun = {
        "ego": "0",
        "dim": dim,
        "totalAccounts": len(ids),
        "sumber": "facebook/0.feat",
        "catatan": "posisi fitur aktif (0-based), dihitung oleh generate_validation.py",
        "accounts": daftar,
    }
    with open(OUT_ACCOUNTS, "w", encoding="utf-8") as fh:
        json.dump(dok_akun, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"-> {OUT_ACCOUNTS} ({os.path.getsize(OUT_ACCOUNTS)} byte, {len(daftar)} akun)")

    # ---------- sapuan 190 pasangan ----------
    pertama = ids[:20]
    assert len(pertama) == 20, f"butuh 20 akun, dapat {len(pertama)}"
    sapuan = []
    for label, fn in (("mentah", mentah), ("aktif", posisi_aktif)):
        for n in (10, 100, 224):
            seq = {i: fn(akun[i], n) for i in pertama}
            sims, lolos = [], 0
            for x in range(len(pertama)):
                for y in range(x + 1, len(pertama)):
                    a, b = pertama[x], pertama[y]
                    sa, sb = seq[a], seq[b]
                    s = dice(lcs(sa, sb), len(sa), len(sb))
                    sims.append(s)
                    if s >= 80.0:
                        lolos += 1
            baris = {
                "representasi": label,
                "N": n,
                "min": round(min(sims), 1),
                "median": round(median(sims), 1),
                "maks": round(max(sims), 1),
                "lolos": lolos,
                "total": len(sims),
            }
            sapuan.append(baris)
            print(f"  {label:7s} N={n:4d}  min={baris['min']:5.1f}  "
                  f"median={baris['median']:5.1f}  maks={baris['maks']:5.1f}  "
                  f"lolos={lolos}/{len(sims)}")

    # ---------- contoh kasus, dimensi penuh ----------
    pasangan = [(207, 250), (236, 271), (152, 346), (5, 9), (278, 331)]
    contoh, hilang = [], []
    for a, b in pasangan:
        if a not in akun or b not in akun:
            hilang.append([a, b])
            continue
        sa, sb = posisi_aktif(akun[a]), posisi_aktif(akun[b])
        l = lcs(sa, sb)
        contoh.append({
            "a": a, "b": b,
            "aktifA": len(sa), "aktifB": len(sb),
            "lcs": l,
            "kemiripan": round(dice(l, len(sa), len(sb)), 1),
            "jaccard": round(jaccard(sa, sb), 1),
        })
        c = contoh[-1]
        print(f"  contoh {a:4d} vs {b:4d}  aktif={c['aktifA']}/{c['aktifB']}  "
              f"lcs={c['lcs']:3d}  sim={c['kemiripan']:5.1f}%  jac={c['jaccard']:5.1f}%")
    if hilang:
        print(f"  pasangan tidak ada di dataset: {hilang}", file=sys.stderr)

    aktif_per_akun = [len(posisi_aktif(v)) for v in akun.values()]
    dok_valid = {
        "sumber": "facebook/0.feat (SNAP Facebook ego-network)",
        "ego": "0",
        "dim": dim,
        "totalAkun": len(ids),
        "akunDisapu": len(pertama),
        "pasanganDisapu": len(pertama) * (len(pertama) - 1) // 2,
        "akunDisapuIds": pertama,
        "rataAktif": round(sum(aktif_per_akun) / len(aktif_per_akun), 2),
        "maksAktif": max(aktif_per_akun),
        "minAktif": min(aktif_per_akun),
        "ambangSapuan": 80,
        "sapuan": sapuan,
        "contoh": contoh,
        "catatan": "Dihitung ulang oleh generate_validation.py dari berkas .feat, "
                   "bukan angka ketik tangan.",
    }
    with open(OUT_VALID, "w", encoding="utf-8") as fh:
        json.dump(dok_valid, fh, ensure_ascii=False, indent=2)
    print(f"-> {OUT_VALID} ({os.path.getsize(OUT_VALID)} byte)")


if __name__ == "__main__":
    main()
