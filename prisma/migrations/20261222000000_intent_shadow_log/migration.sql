-- Mode bayangan label maksud kamus: hanya mencatat, tidak memengaruhi balasan.
ALTER TABLE `AutoReplyTriggerLog`
  ADD COLUMN `shadowIntent` VARCHAR(64) NULL,
  ADD COLUMN `shadowConfidence` DOUBLE NULL,
  ADD COLUMN `shadowRunnerUp` VARCHAR(64) NULL,
  ADD COLUMN `shadowRunnerUpConf` DOUBLE NULL;
