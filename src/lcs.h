/* file : lcs.h */
#ifndef LCS_H_INCLUDED
#define LCS_H_INCLUDED

#include <string>

#define Nil NULL

/*
 * Satu akun direpresentasikan sebagai DAFTAR POSISI FITUR AKTIF.
 *
 * Dataset .feat berisi vektor biner yang sangat jarang (mayoritas 0).
 * Kalau LCS dijalankan langsung pada vektor mentah, hampir semua posisi
 * bernilai 0 akan cocok, sehingga dua akun yang sama sekali berbeda tetap
 * menghasilkan kemiripan ~90-100% (false positive masif).
 *
 * Karena itu tiap baris diringkas menjadi urutan posisi fitur yang bernilai
 * != 0. LCS atas urutan posisi ini = "fitur mana saja yang aktif dengan
 * urutan sama pada kedua akun" -> baru bermakna sebagai kemiripan perilaku.
 */
struct Akun {
    int id;           /* ID node pada file .feat                        */
    int *pola;        /* daftar posisi fitur aktif, urut menaik         */
    int panjang;      /* banyaknya posisi aktif (= panjang sekuens)     */
    int ukuranPindai; /* N: jumlah posisi fitur yang dipindai           */
};

struct HasilLCS {
    int panjangLCS;      /* panjang LCS kedua sekuens posisi              */
    int aktifA;          /* banyak fitur aktif akun A                     */
    int aktifB;          /* banyak fitur aktif akun B                     */
    double kemiripan;    /* Dice: 2*LCS / (|A| + |B|) * 100%              */
    double jaccard;      /* |A n B| / |A u B| * 100% (pembanding)         */
    bool indikasiBot;    /* kemiripan >= threshold                        */
    double waktuMs;      /* running time dalam milidetik                  */
    bool dilewati;       /* rekursif naif kena batas langkah              */
    long long langkah;   /* jumlah pemanggilan fungsi rekursif            */
};

/* Batas jumlah pemanggilan rekursif naif supaya program tidak hang.
 * Rekursif naif punya kompleksitas O(2^(m+n)); tanpa batas, N=22 saja
 * sudah bisa membekukan program selama menit-menitan. */
const long long BATAS_LANGKAH = 50000000LL;

/* Pembacaan pola aktivitas akun dari file .feat */
bool loadAkun(std::string namaFile, int targetId, int inputSize, Akun &hasil);
void hapusAkun(Akun &A);

/* Algoritma LCS
 *   metode 1 : iteratif      O(m*n)        memori O(n)
 *   metode 2 : rekursif naif O(2^(m+n))    dibatasi BATAS_LANGKAH
 *   metode 4 : rekursif memo O(m*n)        memori O(m*n)
 */
int lcsIteratif(const int seq1[], int m, const int seq2[], int n);
int lcsRekursif(const int seq1[], int m, const int seq2[], int n,
                long long &langkah, long long batas);
int lcsRekursifMemo(const int seq1[], int m, const int seq2[], int n,
                    long long &langkah);

/* Pengujian, perhitungan kemiripan, tabel, dan grafik */
HasilLCS ujiLCS(const Akun &A, const Akun &B, int metode, double threshold);
void cetakTabel(const int ukuran[], const int aktifA[], const int aktifB[],
                const int lcsI[], const double wIter[],
                const int lcsR[], const double wRek[],
                const int lcsM[], const double wMemo[],
                int jumlah);
void cetakGrafik(const int ukuran[], const double wIter[],
                 const double wRek[], const double wMemo[], int jumlah);

#endif /* LCS_H_INCLUDED */
