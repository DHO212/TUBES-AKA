/* file : main.cpp */
#include <iostream>
#include <fstream>
#include <iomanip>
#include <string>
#include "lcs.h"

using namespace std;

const int MAX_UJI = 20;

string cariPathFeat(string egoId) {
    string path1 = "facebook/" + egoId + ".feat";
    ifstream cek1(path1.c_str());
    if (cek1.is_open()) {
        cek1.close();
        return path1;
    }

    string path2 = "../facebook/" + egoId + ".feat";
    ifstream cek2(path2.c_str());
    if (cek2.is_open()) {
        cek2.close();
        return path2;
    }

    return path1;
}

void tampilHasil(int idA, int idB, string metode, HasilLCS h) {
    cout << "----------------------------------------" << endl;
    cout << "Metode          : " << metode << endl;
    cout << "Pasangan Akun   : " << idA << " vs " << idB << endl;
    cout << "Panjang LCS     : " << h.panjangLCS << endl;
    cout << fixed << setprecision(2);
    cout << "Kemiripan Pola  : " << h.kemiripan << "%" << endl;
    cout << "Status Indikasi : "
         << (h.indikasiBot ? "TERINDIKASI MIRIP / POTENSI BOT" : "NORMAL / POLA BERBEDA") << endl;
    cout << fixed << setprecision(4);
    cout << "Running Time    : " << h.waktuMs << " ms" << endl;
    cout << "----------------------------------------" << endl;
}

void menuDeteksi(string egoId, int idA, int idB, double threshold) {
    int metode = 1;
    int inputSize = 10;

    cout << "\nPilih algoritma:" << endl;
    cout << "1. Iteratif" << endl;
    cout << "2. Rekursif" << endl;
    cout << "3. Keduanya (Iteratif & Rekursif)" << endl;
    cout << "Pilihan (1/2/3): ";
    cin >> metode;

    cout << "Masukkan input size: ";
    cin >> inputSize;
    if (inputSize <= 0) {
        cout << "Input size harus > 0." << endl;
        return;
    }

    if ((metode == 2 || metode == 3) && inputSize > 20) {
        char lanjut;
        cout << "Peringatan: Rekursif O(2^(m+n)) bisa sangat lama untuk input size > 20. Lanjut? (y/n): ";
        cin >> lanjut;
        if (lanjut != 'y' && lanjut != 'Y') {
            if (metode == 3) {
                metode = 1;
            } else {
                return;
            }
        }
    }

    Akun A = {idA, Nil, 0};
    Akun B = {idB, Nil, 0};
    string fileFeat = cariPathFeat(egoId);
    if (!loadAkun(fileFeat, idA, inputSize, A) || !loadAkun(fileFeat, idB, inputSize, B)) {
        cout << "Gagal memuat akun dari " << fileFeat << endl;
        hapusAkun(A);
        hapusAkun(B);
        return;
    }

    if (metode == 1 || metode == 3) {
        tampilHasil(idA, idB, "LCS Iteratif (O(m*n))", ujiLCS(A, B, false, threshold));
    }
    if (metode == 2 || metode == 3) {
        tampilHasil(idA, idB, "LCS Rekursif (O(2^(m+n)))", ujiLCS(A, B, true, threshold));
    }

    hapusAkun(A);
    hapusAkun(B);
}

void menuBenchmark(string egoId, int idA, int idB, double threshold) {
    int mode = 1;
    int batasRekursif = 18;
    int ukuran[MAX_UJI];
    double wIter[MAX_UJI];
    double wRek[MAX_UJI];
    int lcsI[MAX_UJI];
    int lcsR[MAX_UJI];
    int jumlah = 0;

    cout << "\nPilih variasi input size:" << endl;
    cout << "1. Preset (1, 5, 10, 15, 18, 20, 100, 500, 1000)" << endl;
    cout << "2. Input manual" << endl;
    cout << "Pilihan (1/2): ";
    cin >> mode;

    if (mode == 1) {
        int preset[9] = {1, 5, 10, 15, 18, 20, 100, 500, 1000};
        jumlah = 9;
        for (int i = 0; i < jumlah; i++) {
            ukuran[i] = preset[i];
        }
    } else {
        cout << "Jumlah variasi (1.." << MAX_UJI << "): ";
        cin >> jumlah;
        if (jumlah < 1 || jumlah > MAX_UJI) {
            cout << "Jumlah tidak valid." << endl;
            return;
        }
        for (int i = 0; i < jumlah; i++) {
            cout << "  Input size ke-" << (i + 1) << ": ";
            cin >> ukuran[i];
        }
    }

    cout << "Batas maks input size untuk Rekursif (disarankan <= 20): ";
    cin >> batasRekursif;

    string fileFeat = cariPathFeat(egoId);
    for (int i = 0; i < jumlah; i++) {
        Akun A = {idA, Nil, 0};
        Akun B = {idB, Nil, 0};
        if (ukuran[i] <= 0 || !loadAkun(fileFeat, idA, ukuran[i], A) || !loadAkun(fileFeat, idB, ukuran[i], B)) {
            cout << "Gagal memuat akun untuk ukuran " << ukuran[i] << endl;
            hapusAkun(A);
            hapusAkun(B);
            return;
        }

        HasilLCS hI = ujiLCS(A, B, false, threshold);
        wIter[i] = hI.waktuMs;
        lcsI[i] = hI.panjangLCS;

        if (ukuran[i] <= batasRekursif) {
            HasilLCS hR = ujiLCS(A, B, true, threshold);
            wRek[i] = hR.waktuMs;
            lcsR[i] = hR.panjangLCS;
        } else {
            wRek[i] = -1.0;
            lcsR[i] = -1;
        }

        hapusAkun(A);
        hapusAkun(B);
    }

    cetakTabel(ukuran, wIter, wRek, lcsI, lcsR, jumlah);
    cetakGrafik(ukuran, wIter, wRek, jumlah);
}

int main() {
    string egoId = "0";
    int idA = 1;
    int idB = 2;
    double threshold = 80.0;
    int pilihan = -1;

    do {
        cout << "\n====================================================" << endl;
        cout << " DETEKSI KEMIRIPAN POLA PERILAKU AKUN (LCS)" << endl;
        cout << "====================================================" << endl;
        cout << "Dataset: Ego=" << egoId << " | Akun A=" << idA << " | Akun B=" << idB
             << " | Threshold=" << threshold << "%" << endl;
        cout << "1. Uji Deteksi (Pilih Iteratif / Rekursif & Input Size)" << endl;
        cout << "2. Benchmark Iteratif vs Rekursif (Tabel & Grafik)" << endl;
        cout << "3. Ubah Dataset Ego / ID Akun / Threshold" << endl;
        cout << "0. Keluar" << endl;
        cout << "Pilih menu: ";
        cin >> pilihan;

        switch (pilihan) {
            case 1:
                menuDeteksi(egoId, idA, idB, threshold);
                break;
            case 2:
                menuBenchmark(egoId, idA, idB, threshold);
                break;
            case 3:
                cout << "Ego ID (0, 107, 348, 414, 686, 698, 1684, 1912, 3437, 3980): ";
                cin >> egoId;
                cout << "ID Akun A: ";
                cin >> idA;
                cout << "ID Akun B: ";
                cin >> idB;
                cout << "Threshold bot (%): ";
                cin >> threshold;
                break;
            case 0:
                cout << "Program selesai." << endl;
                break;
            default:
                cout << "Pilihan tidak valid." << endl;
                break;
        }
    } while (pilihan != 0);

    return 0;
}
