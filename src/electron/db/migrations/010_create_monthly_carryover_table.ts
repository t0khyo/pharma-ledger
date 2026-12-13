import { Database } from "better-sqlite3";

export function createMonthlyCarryoverTable(db: Database) {
  console.log("Running migration: 010_create_monthly_carryover_table");

  db.exec(`
    CREATE TABLE IF NOT EXISTS monthly_carryover (
      month_start_date DATE PRIMARY KEY,
      amount DECIMAL(10,2) NOT NULL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  console.log("Migration complete: 010_create_monthly_carryover_table");
}
