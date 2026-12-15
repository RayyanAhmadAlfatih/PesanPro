# GET settings/system mengekspos field admin ke user biasa

- Bahaya: rendah
- Langkah: GET /api/settings/system dengan sesi user biasa
- Harapan: user hanya dapat field yang dipakai (appName, timezone, dsb.); superadmin dapat lengkap
- Kenyataan: seluruh baris SystemConfig ikut (capacityLimits, vpsMonthlyCostIdr, detail rekening)
- Bukti: route GET mengembalikan config mentah tanpa pemangkasan peran
