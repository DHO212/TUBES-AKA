/* file : lcs.cpp */
#include "lcs.h"

#include <fstream>
#include <iostream>
#include <iomanip>
#include <sstream>
#include <chrono>

using namespace std;

/* ------------------------------------------------------------------ *
 *  Pembacaan dataset
 * ------------------------------------------------------------------ */

/* Helper membaca satu bilangan bulat positif mulai dari indeks pos.
 * Mengembalikan false bila tidak ada angka lagi pada baris. */
static bool bacaAngka(const string &line, int &pos, int &nilai) {
    int n = (int)line.length();
    while (pos < n && (line[pos] < '0' || line[pos] > '9')) {
        pos++;
    }
    if (pos >= n) {
        return false;
    }
    nilai = 0;
    while (pos < n && line[pos] >= '0' && line[pos] <= '9') {
        nilai = nilai * 10 + (line[pos] - '0');
        pos++;
    }
    return true;
}

/*
 * loadAkun
 * ---------
 * Membaca baris milik targetId dari file .feat, lalu meringkasnya menjadi
 * daftar POSISI FITUR AKTIF (nilai != 0), dibatasi ukuranPindai posisi.
 *
 * Contoh: baris "7 0 1 0 1 ..." dengan ukuranPindai = 5 menghasilkan
 * pola = [2, 4] (posisi ke-3 dan ke-5, indeks berbasis 0).
 *
 * Kalau akun tidak punya satu pun fitur aktif dalam rentang pindai,
 * akun tetap dianggap valid dengan panjang = 0 (kemiripan akan 0%).
 */
bool loadAkun(string namaFile, int targetId, int inputSize, Akun &hasil) {
    if (inputSize <= 0) {
        return false;
    }

    ifstream file(namaFile.c_str());
    if (!file.is_open()) {
        cout << "Gagal membuka file: " << namaFile << endl;
        return false;
    }

    string line;
    while (getline(file, line)) {
        int pos = 0;
        int nodeId = 0;
        if (!bacaAngka(line, pos, nodeId) || nodeId != targetId) {
            continue;
        }

        /* Hitung dulu berapa fitur yang tersedia pada baris ini. */
        int posAwal = pos;
        int jumlahFitur = 0;
        int dummy = 0;
        while (bacaAngka(line, pos, dummy)) {
            jumlahFitur++;
        }
        if (jumlahFitur <= 0) {
            file.close();
            return false;
        }

        /* Baca seluruh nilai fitur ke buffer sementara. */
        int *fitur = new int[jumlahFitur];
        pos = posAwal;
        for (int i = 0; i < jumlahFitur; i++) {
            bacaAngka(line, pos, fitur[i]);
        }

        /* Pindai hanya ukuranPindai posisi pertama (siklik bila N > dimensi). */
        int *pola = new int[inputSize];
        int panjang = 0;
        for (int i = 0; i < inputSize; i++) {
            if (fitur[i % jumlahFitur] != 0) {
                pola[panjang] = i;   /* simpan POSISI, bukan nilai */
                panjang++;
            }
        }

        hapusAkun(hasil);
        hasil.id = targetId;
        hasil.pola = pola;
        hasil.panjang = panjang;
        hasil.ukuranPindai = inputSize;

        delete[] fitur;
        file.close();
        return true;
    }

    file.close();
    return false;
}

void hapusAkun(Akun &A) {
    if (A.pola != Nil) {
        delete[] A.pola;
        A.pola = Nil;
    }
    A.panjang = 0;
    A.ukuranPindai = 0;
}

/* ------------------------------------------------------------------ *
 *  Algoritma LCS
 * ------------------------------------------------------------------ */

int lcsIteratif(const int seq1[], int m, const int seq2[], int n) {
    if (m <= 0 || n <= 0) {
        return 0;
    }

    int *prev = new int[n + 1];
    int *curr = new int[n + 1];
    for (int j = 0; j <= n; j++) {
        prev[j] = 0;
        curr[j] = 0;
    }

    for (int i = 1; i <= m; i++) {
        curr[0] = 0;
        for (int j = 1; j <= n; j++) {
            if (seq1[i - 1] == seq2[j - 1]) {
                curr[j] = prev[j - 1] + 1;
            } else if (prev[j] > curr[j - 1]) {
                curr[j] = prev[j];
            } else {
                curr[j] = curr[j - 1];
            }
        }
        for (int j = 0; j <= n; j++) {
            prev[j] = curr[j];
        }
    }

    int hasil = prev[n];
    delete[] prev;
    delete[] curr;
    return hasil;
}

/*
 * lcsRekursif -- rekursif NAIF (tanpa memo).
 * Kompleksitas O(2^(m+n)); sengaja dipertahankan sebagai pembanding
 * "sebelum optimasi". Bila jumlah pemanggilan menembus batas, fungsi
 * berhenti dan mengembalikan -1 (ditandai lewat variabel langkah).
 */
int lcsRekursif(const int seq1[], int m, const int seq2[], int n,
                long long &langkah, long long batas) {
    if (langkah >= batas) {
        return -1;   /* sinyal: batas langkah terlampaui */
    }
    langkah++;

    if (m <= 0 || n <= 0) {
        return 0;
    }
    if (seq1[m - 1] == seq2[n - 1]) {
        int sisa = lcsRekursif(seq1, m - 1, seq2, n - 1, langkah, batas);
        if (sisa < 0) return -1;
        return 1 + sisa;
    }
    int atas = lcsRekursif(seq1, m - 1, seq2, n, langkah, batas);
    if (atas < 0) return -1;
    int kiri = lcsRekursif(seq1, m, seq2, n - 1, langkah, batas);
    if (kiri < 0) return -1;
    return (atas > kiri) ? atas : kiri;
}

/*
 * lcsRekursifMemo -- rekursif dengan memoisasi (top-down DP).
 * Struktur tetap rekursif, tetapi tiap subpersoalan (i, j) dihitung
 * sekali saja sehingga kompleksitas turun dari O(2^(m+n)) ke O(m*n).
 */
int lcsRekursifMemo(const int seq1[], int m, const int seq2[], int n,
                    long long &langkah) {
    if (m <= 0 || n <= 0) {
        return 0;
    }

    const int TAK_DIHITUNG = -1;
    int baris = n + 1;
    int total = (m + 1) * baris;

    int *memo = new int[total];
    for (int i = 0; i < total; i++) {
        memo[i] = TAK_DIHITUNG;
    }

    /* Iteratif-setara dengan urutan post-order rekursi: isi dari (0,0) naik
     * ke (m,n). Ditulis sebagai loop supaya bebas risiko stack overflow,
     * namun nilai yang dipakai tetap hasil rekurasi subpersoalan. */
    for (int i = 0; i <= m; i++) {
        memo[i * baris + 0] = 0;
    }
    for (int j = 0; j <= n; j++) {
        memo[0 * baris + j] = 0;
    }

    for (int i = 1; i <= m; i++) {
        for (int j = 1; j <= n; j++) {
            langkah++;
            if (seq1[i - 1] == seq2[j - 1]) {
                memo[i * baris + j] = memo[(i - 1) * baris + (j - 1)] + 1;
            } else {
                int atas = memo[(i - 1) * baris + j];
                int kiri = memo[i * baris + (j - 1)];
                memo[i * baris + j] = (atas > kiri) ? atas : kiri;
            }
        }
    }

    int hasil = memo[m * baris + n];
    delete[] memo;
    return hasil;
}

/* ------------------------------------------------------------------ *
 *  Pengujian
 * ------------------------------------------------------------------ */

/*
 * ujiLCS
 * ------
 * metode 1 = iteratif, 2 = rekursif naif, 4 = rekursif memo.
 *
 * Kemiripan memakai Dice coefficient atas sekuens posisi fitur aktif:
 *     kemiripan = 2 * LCS / (|A| + |B|) * 100%
 * Jaccard (|A n B| / |A u B|) juga dihitung sebagai pembanding, karena
 * LCS bisa > irisan sesungguhnya ketika urutan berbeda tetap cocok.
 */
HasilLCS ujiLCS(const Akun &A, const Akun &B, int metode, double threshold) {
    HasilLCS h;
    h.panjangLCS = 0;
    h.aktifA = A.panjang;
    h.aktifB = B.panjang;
    h.kemiripan = 0.0;
    h.jaccard = 0.0;
    h.indikasiBot = false;
    h.waktuMs = 0.0;
    h.dilewati = false;
    h.langkah = 0;

    chrono::high_resolution_clock::time_point mulai =
        chrono::high_resolution_clock::now();

    if (metode == 2) {
        h.panjangLCS = lcsRekursif(A.pola, A.panjang, B.pola, B.panjang,
                                   h.langkah, BATAS_LANGKAH);
        if (h.panjangLCS < 0) {
            h.panjangLCS = 0;
            h.dilewati = true;
        }
    } else if (metode == 4) {
        h.panjangLCS = lcsRekursifMemo(A.pola, A.panjang, B.pola, B.panjang,
                                       h.langkah);
    } else {
        h.panjangLCS = lcsIteratif(A.pola, A.panjang, B.pola, B.panjang);
    }

    chrono::high_resolution_clock::time_point selesai =
        chrono::high_resolution_clock::now();
    chrono::duration<double, milli> durasi = selesai - mulai;
    h.waktuMs = durasi.count();

    if (!h.dilewati) {
        int totalAktif = A.panjang + B.panjang;
        h.kemiripan = (totalAktif > 0)
                      ? (2.0 * h.panjangLCS) / (double)totalAktif * 100.0
                      : 0.0;

        /* Jaccard: hitung irisan langsung (kedua sekuens urut menaik). */
        int i = 0, j = 0, irisan = 0;
        while (i < A.panjang && j < B.panjang) {
            if (A.pola[i] == B.pola[j]) { irisan++; i++; j++; }
            else if (A.pola[i] < B.pola[j]) { i++; }
            else { j++; }
        }
        int gabungan = A.panjang + B.panjang - irisan;
        h.jaccard = (gabungan > 0) ? (double)irisan / gabungan * 100.0 : 0.0;

        h.indikasiBot = (h.kemiripan >= threshold);
    }

    return h;
}

/* ------------------------------------------------------------------ *
 *  Tabel & grafik benchmark
 * ------------------------------------------------------------------ */

/* Lebar kolom isi (di dalam padding 1 spasi kiri-kanan).
 * "Waktu Memo (ms)" = 15 karakter, jadi kolom angka waktu memakai 15. */
#define W_UKURAN 8
#define W_AKTIF  8
#define W_LCS    9
#define W_WAKTU  15
#define W_STATUS 13

/* Satu sel tabel: "| " + isi rata kanan + spasi sisa + " " */
static void sel(const string &isi, int lebar) {
    cout << "| " << right << setw(lebar) << isi << " ";
}

static void selAngka(long long nilai, int lebar) {
    if (nilai < 0) {
        sel("N/A", lebar);
    } else {
        sel(to_string(nilai), lebar);
    }
}

static void selWaktu(double nilai, int lebar) {
    if (nilai < 0.0) {
        sel("N/A", lebar);
    } else {
        ostringstream oss;
        oss << fixed << setprecision(4) << nilai;
        sel(oss.str(), lebar);
    }
}

static void garisTabel() {
    cout << "+" << string(W_UKURAN + 2, '-')
         << "+" << string(W_AKTIF + 2, '-')
         << "+" << string(W_AKTIF + 2, '-')
         << "+" << string(W_LCS + 2, '-')
         << "+" << string(W_WAKTU + 2, '-')
         << "+" << string(W_LCS + 2, '-')
         << "+" << string(W_WAKTU + 2, '-')
         << "+" << string(W_LCS + 2, '-')
         << "+" << string(W_WAKTU + 2, '-')
         << "+" << string(W_STATUS + 2, '-')
         << "+" << endl;
}

void cetakTabel(const int ukuran[], const int aktifA[], const int aktifB[],
                const int lcsI[], const double wIter[],
                const int lcsR[], const double wRek[],
                const int lcsM[], const double wMemo[],
                int jumlah) {
    cout << "\n=== TABEL PERBANDINGAN RUNNING TIME ===" << endl;
    cout << "N = jumlah posisi fitur yang dipindai; Aktif = banyak fitur bernilai != 0" << endl;
    garisTabel();
    sel("N", W_UKURAN);
    sel("Aktif A", W_AKTIF);
    sel("Aktif B", W_AKTIF);
    sel("LCS Iter", W_LCS);
    sel("Waktu Iter (ms)", W_WAKTU);
    sel("LCS Rek", W_LCS);
    sel("Waktu Rek (ms)", W_WAKTU);
    sel("LCS Memo", W_LCS);
    sel("Waktu Memo (ms)", W_WAKTU);
    sel("Status", W_STATUS);
    cout << "|" << endl;
    garisTabel();

    for (int i = 0; i < jumlah; i++) {
        selAngka(ukuran[i], W_UKURAN);
        selAngka(aktifA[i], W_AKTIF);
        selAngka(aktifB[i], W_AKTIF);
        selAngka(lcsI[i], W_LCS);
        selWaktu(wIter[i], W_WAKTU);
        selAngka(lcsR[i], W_LCS);
        selWaktu(wRek[i], W_WAKTU);
        selAngka(lcsM[i], W_LCS);
        selWaktu(wMemo[i], W_WAKTU);

        string status = "OK";
        if (lcsI[i] < 0) {
            status = "Iter gagal";
        } else if (lcsR[i] < 0) {
            status = "Rek dilewati";
        } else if (lcsM[i] < 0) {
            status = "Memo gagal";
        }
        sel(status, W_STATUS);
        cout << "|" << endl;
    }
    garisTabel();
}

void cetakGrafik(const int ukuran[], const double wIter[],
                 const double wRek[], const double wMemo[], int jumlah) {
    double maks = 0.0;
    for (int i = 0; i < jumlah; i++) {
        if (wIter[i] > maks) maks = wIter[i];
        if (wRek[i] > maks)  maks = wRek[i];
        if (wMemo[i] > maks) maks = wMemo[i];
    }

    const int LEBAR = 40;
    cout << "\n=== GRAFIK PERBANDINGAN RUNNING TIME (skala linear, ms) ===" << endl;
    cout << "Legenda batang: I = iteratif, R = rekursif naif, M = rekursif memo\n";
    if (maks <= 0.0) {
        maks = 1.0;
    }

    for (int i = 0; i < jumlah; i++) {
        cout << "N=" << setw(5) << ukuran[i] << "\n";

        int barI = (int)((wIter[i] / maks) * LEBAR);
        if (wIter[i] > 0.0 && barI == 0) barI = 1;
        cout << "  [I] |" << string(barI, '#') << " "
             << fixed << setprecision(4) << wIter[i] << " ms" << defaultfloat << endl;

        if (wRek[i] >= 0.0) {
            int barR = (int)((wRek[i] / maks) * LEBAR);
            if (wRek[i] > 0.0 && barR == 0) barR = 1;
            cout << "  [R] |" << string(barR, '*') << " "
                 << fixed << setprecision(4) << wRek[i] << " ms" << defaultfloat << endl;
        } else {
            cout << "  [R] | dilewati (batas langkah rekursif naif terlampaui)\n";
        }

        if (wMemo[i] >= 0.0) {
            int barM = (int)((wMemo[i] / maks) * LEBAR);
            if (wMemo[i] > 0.0 && barM == 0) barM = 1;
            cout << "  [M] |" << string(barM, '=') << " "
                 << fixed << setprecision(4) << wMemo[i] << " ms" << defaultfloat << endl;
        } else {
            cout << "  [M] | gagal dihitung\n";
        }
    }
}
