# Tidak ada jalur penghapusan bukti bayar

- Bahaya: sedang
- Langkah: admin verifikasi pembayaran di /dashboard/superadmin/pembayaran
- Harapan: admin bisa memilih hapus bukti (sesuai keputusan pemilik 13 Des: pilih per kasus saat verifikasi)
- Kenyataan: tidak ada endpoint/tombol hapus bukti; bukti tersimpan sampai script media:purge
- Bukti: grep deleteStoredPaymentProof di src/app/api/admin = kosong; halaman pembayaran hanya punya tautan "Lihat bukti"
