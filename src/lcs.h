/* file : lcs.h */
#ifndef LCS_H_INCLUDED
#define LCS_H_INCLUDED

#include <iostream>
#include <string>

#define Nil NULL

using namespace std;

struct Akun {
    int id;
    int *pola;
    int panjang;
};

struct HasilLCS {
    int panjangLCS;
    double kemiripan;
    bool indikasiBot;
    double waktuMs;
};

/* Pembacaan pola aktivitas akun dari file .feat */
bool loadAkun(string namaFile, int targetId, int inputSize, Akun &hasil);
void hapusAkun(Akun &A);

/* Algoritma LCS Iteratif dan Rekursif */
int lcsIteratif(int seq1[], int m, int seq2[], int n);
int lcsRekursif(int seq1[], int m, int seq2[], int n);

/* Pengujian, perhitungan kemiripan, tabel, dan grafik */
HasilLCS ujiLCS(Akun A, Akun B, bool pakaiRekursif, double threshold);
void cetakTabel(int ukuran[], double wIter[], double wRek[], int lcsI[], int lcsR[], int jumlah);
void cetakGrafik(int ukuran[], double wIter[], double wRek[], int jumlah);

#endif // LCS_H_INCLUDED
