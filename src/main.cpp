/* file : main.cpp
 *
 * Tugas Besar Analisis Kompleksitas Algoritma (AKA)
 * Deteksi kemiripan pola perilaku akun media sosial dengan Longest Common
 * Subsequence (LCS), membandingkan tiga varian implementasi:
 *
 *   1. LCS iteratif        -- O(m*n)      memori O(n)
 *   2. LCS rekursif naif   -- O(2^(m+n))  memori O(m+n)
 *   3. LCS rekursif memo   -- O(m*n)      memori O(m*n)
 *
 * Dataset: SNAP Facebook ego-network (.feat = vektor fitur anonim per node).
 */
#include <iostream>
#include <fstream>
#include <iomanip>
#include <climits>
#include <string>
#include "lcs.h"

using namespace std;

const int MAX_UJI = 20;
const int BATAS_NAIF = 26;          /* m+n di atas ini = >20 juta langkah, lambat */
const double THRESHOLD_DEFAULT = 60.0;

/* Membaca satu baris masukan sebagai bilangan bulat yang tervalidasi.
 * Mengembalikan false bila masukan tidak valid / EOF, sekaligus membersihkan
 * state cin supaya menu tidak terjebak loop tak berujung saat user
 * mengetik huruf. */
bool bacaMenu(int &nilai) {
    if (cin >> nilai) {
        return true;
    }
    if (cin.eof()) {
        return false;
    }
    cin.clear();
    string buang;
    getline(cin, buang);
    cout << "  ! Masukan harus angka, coba lagi.\n";
    return false;
}

bool bacaMenuDouble(double &nilai) {
    if (cin >> nilai) {
        return true;
    }
    if (cin.eof()) {
        return false;
    }
    cin.clear();
    string buang;
    getline(cin, buang);
    cout << "  ! Masukan harus angka, coba lagi.\n";
    return false;
}

/* Mengosongkan sisa baris supaya getline berikutnya tidak menelan newline. */
void bersihkanBaris() {
    string buang;
    getline(cin, buang);
}

string cariPathFeat(const string &egoId) {
    string kandidat[3];
    kandidat[0] = "facebook/" + egoId + ".feat";
    kandidat[1] = "../facebook/" + egoId + ".feat";
    kandidat[2] = "data/facebook/" + egoId + ".feat";

    for (int i = 0; i < 3; i++) {
        ifstream cek(kandidat[i].c_str());
        if (cek.is_open()) {
            cek.close();
            return kandidat[i];
        }
    }
    return kandidat[0];   /* tetap dikembalikan supaya pesan error informatif */
}

/* Validasi ego id: cek file benar-benar ada sebelum masuk ke menu. */
bool egoValid(const string &egoId) {
    ifstream cek(cariPathFeat(egoId).c_str());
    bool ok = cek.is_open();
    if (ok) cek.close();
    return ok;
}

void tampilHasil(int idA, int idB, const string &metode, const HasilLCS &h) {
    cout << "\n----------------------------------------" << endl;
    cout << "Metode          : " << metode << endl;
    cout << "Pasangan Akun   : " << idA << " vs " << idB << endl;
    cout << "Fitur Aktif     : A=" << h.aktifA << "  B=" << h.aktifB << endl;

    if (h.dilewati) {
        cout << "Panjang LCS     : -" << endl;
        cout << "Kemiripan Pola  : -" << endl;
        cout << "Status Indikasi : DILEWATI (batas langkah rekursif naif "
             << "terlampaui)" << endl;
        cout << "Running Time    : " << fixed << setprecision(4) << h.waktuMs
             << " ms" << defaultfloat << endl;
        cout << "----------------------------------------" << endl;
        return;
    }

    cout << "Panjang LCS     : " << h.panjangLCS << endl;
    cout << fixed << setprecision(2);
    cout << "Kemiripan Pola  : " << h.kemiripan << "%" << endl;
    cout << "Jaccard         : " << h.jaccard << "%" << endl;
    cout << defaultfloat;
    cout << "Status Indikasi : "
         << (h.indikasiBot ? "TERINDIKASI MIRIP / POTENSI BOT"
                           : "NORMAL / POLA BERBEDA") << endl;
    cout << fixed << setprecision(4);
    cout << "Running Time    : " << h.waktuMs << " ms" << endl;
    cout << defaultfloat;
    if (h.langkah > 0) {
        cout << "Jumlah Langkah  : " << h.langkah << endl;
    }
    cout << "----------------------------------------" << endl;
}

void menuDeteksi(const string &egoId, int idA, int idB, double threshold) {
    int metode = 1;
    int inputSize = 224;   /* dimensi fitur ego 0; N kecil = hampir semua akun nol aktif */

    cout << "\nPilih algoritma:" << endl;
    cout << "  1. Iteratif          O(m*n)      memori O(n)" << endl;
    cout << "  2. Rekursif naif     O(2^(m+n))  memori O(m+n)" << endl;
    cout << "  3. Rekursif memo     O(m*n)      memori O(m*n)" << endl;
    cout << "  4. Ketiganya" << endl;
    cout << "Pilihan (1/2/3/4): ";

    int pilihan;
    if (!bacaMenu(pilihan)) {
        return;
    }
    if (pilihan < 1 || pilihan > 4) {
        cout << "  ! Pilihan tidak valid." << endl;
        return;
    }
    metode = pilihan;

    cout << "Masukkan input size (jumlah posisi fitur yang dipindai): ";
    if (!bacaMenu(inputSize) || inputSize <= 0) {
        cout << "  ! Input size harus > 0." << endl;
        return;
    }

    /* Ukuran pindai boleh kecil, tapi kalau melebihi dimensi file akan
     * diputar ulang (siklik). Beri tahu user supaya tidak bingung kenapa
     * "Aktif" tidak sebesar N. */
    if (inputSize > 5000) {
        cout << "  ! Input size > 5000 membuat tabel sangat lambat, "
             << "disarankan <= 1000." << endl;
    }

    Akun A = {idA, Nil, 0, 0};
    Akun B = {idB, Nil, 0, 0};
    string fileFeat = cariPathFeat(egoId);
    if (!loadAkun(fileFeat, idA, inputSize, A) ||
        !loadAkun(fileFeat, idB, inputSize, B)) {
        cout << "Gagal memuat akun dari " << fileFeat << endl;
        cout << "Cek menu 3: ego " << egoId << " dan ID akun A=" << idA
             << " B=" << idB << endl;
        hapusAkun(A);
        hapusAkun(B);
        return;
    }

    if (A.panjang == 0 || B.panjang == 0) {
        cout << "  ! Salah satu akun tidak punya fitur aktif pada N="
             << inputSize << ", kemiripan akan 0%." << endl;
    }

    if (metode == 1 || metode == 4) {
        tampilHasil(idA, idB, "LCS Iteratif (O(m*n))",
                    ujiLCS(A, B, 1, threshold));
    }
    if (metode == 2 || metode == 4) {
        tampilHasil(idA, idB, "LCS Rekursif Naif (O(2^(m+n)))",
                    ujiLCS(A, B, 2, threshold));
    }
    if (metode == 3 || metode == 4) {
        tampilHasil(idA, idB, "LCS Rekursif Memo (O(m*n))",
                    ujiLCS(A, B, 4, threshold));
    }

    hapusAkun(A);
    hapusAkun(B);
}

void menuBenchmark(const string &egoId, int idA, int idB, double threshold) {
    (void)threshold;

    int ukuran[MAX_UJI];
    int aktifA[MAX_UJI];
    int aktifB[MAX_UJI];
    int lcsI[MAX_UJI];
    double wIter[MAX_UJI];
    int lcsR[MAX_UJI];
    double wRek[MAX_UJI];
    int lcsM[MAX_UJI];
    double wMemo[MAX_UJI];
    int jumlah = 0;

    cout << "\nPilih variasi input size:" << endl;
    cout << "  1. Preset (1, 10, 20, 50, 100, 224, 500, 1000, 2000, 5000, 10000)" << endl;
    cout << "  2. Input manual" << endl;
    cout << "Pilihan (1/2): ";

    int mode;
    if (!bacaMenu(mode)) {
        return;
    }

    if (mode == 1) {
        int preset[11] = {1, 10, 20, 50, 100, 224, 500, 1000, 2000, 5000, 10000};
        jumlah = 11;
        for (int i = 0; i < jumlah; i++) {
            ukuran[i] = preset[i];
        }
    } else if (mode == 2) {
        cout << "Jumlah variasi (1.." << MAX_UJI << "): ";
        if (!bacaMenu(jumlah) || jumlah < 1 || jumlah > MAX_UJI) {
            cout << "  ! Jumlah tidak valid." << endl;
            return;
        }
        for (int i = 0; i < jumlah; i++) {
            cout << "  Input size ke-" << (i + 1) << ": ";
            if (!bacaMenu(ukuran[i]) || ukuran[i] <= 0) {
                cout << "  ! Input size harus > 0." << endl;
                return;
            }
        }
    } else {
        cout << "  ! Pilihan tidak valid." << endl;
        return;
    }

    int batasNaif = BATAS_NAIF;
    cout << "Batas maks input size untuk Rekursif Naif (disarankan <= "
         << BATAS_NAIF << "): ";
    if (!bacaMenu(batasNaif) || batasNaif < 0) {
        cout << "  ! Batas tidak valid, memakai " << BATAS_NAIF << "." << endl;
        batasNaif = BATAS_NAIF;
    }

    string fileFeat = cariPathFeat(egoId);
    for (int i = 0; i < jumlah; i++) {
        Akun A = {idA, Nil, 0, 0};
        Akun B = {idB, Nil, 0, 0};
        if (ukuran[i] <= 0 ||
            !loadAkun(fileFeat, idA, ukuran[i], A) ||
            !loadAkun(fileFeat, idB, ukuran[i], B)) {
            cout << "Gagal memuat akun untuk ukuran " << ukuran[i] << endl;
            hapusAkun(A);
            hapusAkun(B);
            /* tetap isi slot supaya tabel konsisten */
            ukuran[i] = (ukuran[i] > 0) ? ukuran[i] : 0;
            aktifA[i] = 0; aktifB[i] = 0;
            lcsI[i] = -1; wIter[i] = -1.0;
            lcsR[i] = -1; wRek[i] = -1.0;
            lcsM[i] = -1; wMemo[i] = -1.0;
            continue;
        }

        aktifA[i] = A.panjang;
        aktifB[i] = B.panjang;

        HasilLCS hI = ujiLCS(A, B, 1, threshold);
        wIter[i] = hI.waktuMs;
        lcsI[i] = hI.dilewati ? -1 : hI.panjangLCS;

        if (A.panjang + B.panjang <= batasNaif) {
            HasilLCS hR = ujiLCS(A, B, 2, threshold);
            if (hR.dilewati) {
                lcsR[i] = -1;
                wRek[i] = hR.waktuMs;   /* waktu sampai batas langkah tercapai */
            } else {
                lcsR[i] = hR.panjangLCS;
                wRek[i] = hR.waktuMs;
            }
        } else {
            lcsR[i] = -1;
            wRek[i] = -1.0;
        }

        HasilLCS hM = ujiLCS(A, B, 4, threshold);
        lcsM[i] = hM.dilewati ? -1 : hM.panjangLCS;
        wMemo[i] = hM.dilewati ? -1.0 : hM.waktuMs;

        hapusAkun(A);
        hapusAkun(B);
    }

    cetakTabel(ukuran, aktifA, aktifB, lcsI, wIter, lcsR, wRek, lcsM, wMemo, jumlah);
    cetakGrafik(ukuran, wIter, wRek, wMemo, jumlah);
}

void menuUbahPengaturan(string &egoId, int &idA, int &idB, double &threshold) {
    cout << "\nEgo ID (0, 107, 348, 414, 686, 698, 1684, 1912, 3437, 3980): ";
    string egoBaru;
    if (!(cin >> egoBaru)) {
        cout << "  ! Gagal membaca ego ID." << endl;
        bersihkanBaris();
        return;
    }
    if (!egoValid(egoBaru)) {
        cout << "  ! File facebook/" << egoBaru
             << ".feat tidak ditemukan, ego ID tidak diubah." << endl;
    } else {
        egoId = egoBaru;
    }

    int idABaru = idA;
    cout << "ID Akun A: ";
    if (bacaMenu(idABaru) && idABaru > 0) {
        idA = idABaru;
    } else {
        cout << "  ! ID akun A tidak diubah." << endl;
    }

    int idBBaru = idB;
    cout << "ID Akun B: ";
    if (bacaMenu(idBBaru) && idBBaru > 0) {
        idB = idBBaru;
    } else {
        cout << "  ! ID akun B tidak diubah." << endl;
    }

    double thresholdBaru = threshold;
    cout << "Threshold bot (0..100, sekarang " << fixed << setprecision(1)
         << threshold << defaultfloat << "): ";
    if (bacaMenuDouble(thresholdBaru) &&
        thresholdBaru >= 0.0 && thresholdBaru <= 100.0) {
        threshold = thresholdBaru;
    } else {
        cout << "  ! Threshold tidak diubah (harus 0..100)." << endl;
    }
}

int main() {
    string egoId = "0";
    int idA = 207;   /* 207 vs 250: kemiripan 80.0%, aktif 10/10 */
    int idB = 250;
    double threshold = THRESHOLD_DEFAULT;
    int pilihan = -1;

    while (true) {
        cout << "\n====================================================" << endl;
        cout << " DETEKSI KEMIRIPAN POLA PERILAKU AKUN (LCS)" << endl;
        cout << "====================================================" << endl;
        cout << " Dataset: Ego=" << egoId
             << " | Akun A=" << idA
             << " | Akun B=" << idB
             << " | Threshold=" << fixed << setprecision(1) << threshold
             << "%" << defaultfloat << endl;
        cout << " 1. Uji Deteksi (pilih algoritma & input size)" << endl;
        cout << " 2. Benchmark Iteratif vs Rekursif Naif vs Rekursif Memo" << endl;
        cout << " 3. Ubah Dataset Ego / ID Akun / Threshold" << endl;
        cout << " 0. Keluar" << endl;
        cout << "Pilih menu: ";

        if (!bacaMenu(pilihan)) {
            if (cin.eof()) {
                cout << "\n(EOF diterima, program selesai.)" << endl;
                break;
            }
            continue;
        }

        switch (pilihan) {
            case 1:
                menuDeteksi(egoId, idA, idB, threshold);
                break;
            case 2:
                menuBenchmark(egoId, idA, idB, threshold);
                break;
            case 3:
                menuUbahPengaturan(egoId, idA, idB, threshold);
                break;
            case 0:
                cout << "Program selesai." << endl;
                return 0;
            default:
                cout << "  ! Pilihan menu tidak valid (0-3)." << endl;
                break;
        }
    }

    return 0;
}
