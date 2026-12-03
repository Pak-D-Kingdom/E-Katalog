-- Kolom penanda hasil verifikasi gambar produk.
-- Idempotent: aman kalau kolom sudah pernah dibuat lewat `prisma db push`.
SET @exists := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'produk'
    AND COLUMN_NAME = 'foto_dicek_pada'
);

SET @sql := IF(
  @exists = 0,
  'ALTER TABLE `produk` ADD COLUMN `foto_dicek_pada` DATETIME(3) NULL',
  'DO 0'
);

PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
