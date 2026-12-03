CREATE TABLE `bulk_update_batch` (
  `id` VARCHAR(36) NOT NULL,
  `restore_code` VARCHAR(48) NOT NULL,
  `status` VARCHAR(30) NOT NULL DEFAULT 'preview',
  `scope` VARCHAR(30) NOT NULL,
  `preview_data` JSON NOT NULL,
  `total_skus` INTEGER NOT NULL DEFAULT 0,
  `changed_skus` INTEGER NOT NULL DEFAULT 0,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `expires_at` DATETIME(3) NOT NULL,
  `committed_at` DATETIME(3) NULL,
  `reverted_at` DATETIME(3) NULL,

  UNIQUE INDEX `bulk_update_batch_restore_code_key`(`restore_code`),
  INDEX `bulk_update_batch_status_created_at_idx`(`status`, `created_at`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `bulk_update_snapshot_item` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `batch_id` VARCHAR(36) NOT NULL,
  `product_id` INTEGER NOT NULL,
  `before_data` JSON NOT NULL,
  `after_version` DATETIME(3) NOT NULL,
  `rolled_back_at` DATETIME(3) NULL,

  UNIQUE INDEX `bulk_update_snapshot_item_batch_id_product_id_key`(`batch_id`, `product_id`),
  INDEX `bulk_update_snapshot_item_product_id_idx`(`product_id`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `bulk_update_snapshot_item`
  ADD CONSTRAINT `bulk_update_snapshot_item_batch_id_fkey`
  FOREIGN KEY (`batch_id`) REFERENCES `bulk_update_batch`(`id`)
  ON DELETE CASCADE ON UPDATE CASCADE;
