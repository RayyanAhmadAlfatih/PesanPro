-- Media storage is no longer sold.
--
-- PesanPro now deletes a file once it has been delivered instead of renting
-- storage per plan, so a MEDIA_STORAGE_BYTES entitlement would promise
-- something the product does not provide. The enum value stays because
-- historical usage rows and audit trails still reference it, but no plan may
-- grant it anymore.
--
-- The per-file upload cap (MEDIA_MAX_UPLOAD_BYTES) is intentionally left in
-- place: it still protects the server from one oversized upload.

DELETE FROM `Entitlement` WHERE `feature` = 'MEDIA_STORAGE_BYTES';

-- Usage counters and ledger rows for the retired feature are kept on purpose.
-- They are the only record of how much storage a tenant used before this
-- change, and nothing reads them for limits anymore.
