-- 二重予約防止: 確定(CONFIRMED)かつ席割当ありの同一(席, 時刻)を禁止
CREATE UNIQUE INDEX "uniq_confirmed_table_slot"
  ON "reservations" ("assignedTableId", "reservedAt")
  WHERE status = 'CONFIRMED' AND "assignedTableId" IS NOT NULL;
