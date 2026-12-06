/* file : lcs.cpp */
#include "lcs.h"
#include <fstream>
#include <chrono>
#include <iomanip>

/* Helper membaca satu bilangan bulat positif mulai dari indeks pos */
bool bacaAngka(string &line, int &pos, int &nilai) {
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

        int *fitur = new int[jumlahFitur];
        pos = posAwal;
        for (int i = 0; i < jumlahFitur; i++) {
            bacaAngka(line, pos, fitur[i]);
        }

        hapusAkun(hasil);
        hasil.id = targetId;
        hasil.panjang = inputSize;
        hasil.pola = new int[inputSize];
        for (int i = 0; i < inputSize; i++) {
            hasil.pola[i] = fitur[i % jumlahFitur];
        }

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
}

int lcsIteratif(int seq1[], int m, int seq2[], int n) {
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

int lcsRekursif(int seq1[], int m, int seq2[], int n) {
    if (m <= 0 || n <= 0) {
        return 0;
    }
    if (seq1[m - 1] == seq2[n - 1]) {
        return 1 + lcsRekursif(seq1, m - 1, seq2, n - 1);
    }
    int atas = lcsRekursif(seq1, m - 1, seq2, n);
    int kiri = lcsRekursif(seq1, m, seq2, n - 1);
    return (atas > kiri) ? atas : kiri;
}

HasilLCS ujiLCS(Akun A, Akun B, bool pakaiRekursif, double threshold) {
    HasilLCS h;
    chrono::high_resolution_clock::time_point mulai = chrono::high_resolution_clock::now();
    if (pakaiRekursif) {
        h.panjangLCS = lcsRekursif(A.pola, A.panjang, B.pola, B.panjang);
    } else {
        h.panjangLCS = lcsIteratif(A.pola, A.panjang, B.pola, B.panjang);
    }
    chrono::high_resolution_clock::time_point selesai = chrono::high_resolution_clock::now();

    chrono::duration<double, milli> durasi = selesai - mulai;
    h.waktuMs = durasi.count();
    h.kemiripan = (A.panjang + B.panjang > 0)
                  ? (2.0 * h.panjangLCS) / (double)(A.panjang + B.panjang) * 100.0
                  : 0.0;
    h.indikasiBot = (h.kemiripan >= threshold);
    return h;
}

void cetakTabel(int ukuran[], double wIter[], double wRek[], int lcsI[], int lcsR[], int jumlah) {
    cout << "\n=== TABEL PERBANDINGAN RUNNING TIME ===" << endl;
    cout << "+------------+----------+---------------+----------+---------------+" << endl;
    cout << "| Input Size | LCS Iter | Waktu Iter(ms)| LCS Rekr | Waktu Rek(ms) |" << endl;
    cout << "+------------+----------+---------------+----------+---------------+" << endl;
    for (int i = 0; i < jumlah; i++) {
        cout << "| " << setw(10) << ukuran[i]
             << " | " << setw(8) << lcsI[i]
             << " | " << setw(13) << fixed << setprecision(4) << wIter[i];
        if (wRek[i] < 0.0) {
            cout << " | " << setw(8) << "N/A"
                 << " | " << setw(13) << "Dilewati" << " |" << endl;
        } else {
            cout << " | " << setw(8) << lcsR[i]
                 << " | " << setw(13) << fixed << setprecision(4) << wRek[i] << " |" << endl;
        }
    }
    cout << "+------------+----------+---------------+----------+---------------+" << endl;
}

void cetakGrafik(int ukuran[], double wIter[], double wRek[], int jumlah) {
    double maks = 0.0;
    for (int i = 0; i < jumlah; i++) {
        if (wIter[i] > maks) maks = wIter[i];
        if (wRek[i] > maks) maks = wRek[i];
    }

    const int LEBAR = 40;
    cout << "\n=== GRAFIK PERBANDINGAN RUNNING TIME (ms) ===" << endl;
    for (int i = 0; i < jumlah; i++) {
        int barI = (maks > 0.0 && wIter[i] > 0.0) ? (int)((wIter[i] / maks) * LEBAR) : 0;
        if (wIter[i] > 0.0 && barI == 0) barI = 1;

        cout << "N=" << setw(5) << ukuran[i] << " [Iter ] |";
        for (int b = 0; b < barI; b++) cout << "#";
        cout << " " << fixed << setprecision(4) << wIter[i] << " ms" << endl;

        if (wRek[i] >= 0.0) {
            int barR = (maks > 0.0 && wRek[i] > 0.0) ? (int)((wRek[i] / maks) * LEBAR) : 0;
            if (wRek[i] > 0.0 && barR == 0) barR = 1;

            cout << "        [Rekur] |";
            for (int b = 0; b < barR; b++) cout << "*";
            cout << " " << fixed << setprecision(4) << wRek[i] << " ms" << endl;
        } else {
            cout << "        [Rekur] | (dilewati, terlalu besar untuk O(2^(m+n)))" << endl;
        }
    }
}
