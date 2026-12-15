import type { Database } from "better-sqlite3";

export function addIncomeChannels(db: Database) {
  console.log("Running migration: 011_add_income_channels");

  const columns = db.pragma("table_info(financial_entry)") as {
    name: string;
  }[];
  const hasColumn = (name: string) => columns.some((c) => c.name === name);

  if (!hasColumn("cash_income")) {
    db.exec(
      `ALTER TABLE financial_entry ADD COLUMN cash_income DECIMAL(10,2) DEFAULT 0;`
    );
  }

  if (!hasColumn("wallet_income")) {
    db.exec(
      `ALTER TABLE financial_entry ADD COLUMN wallet_income DECIMAL(10,2) DEFAULT 0;`
    );
  }

  if (!hasColumn("instapay_income")) {
    db.exec(
      `ALTER TABLE financial_entry ADD COLUMN instapay_income DECIMAL(10,2) DEFAULT 0;`
    );
  }

  // Move legacy income into the cash channel. Only touches rows that have no
  // channel data yet, so it is safe to run on every startup and never
  // overwrites values saved by the new UI.
  db.exec(`
    UPDATE financial_entry
    SET cash_income = income
    WHERE COALESCE(cash_income, 0) = 0
      AND COALESCE(wallet_income, 0) = 0
      AND COALESCE(instapay_income, 0) = 0
      AND COALESCE(income, 0) <> 0;
  `);

  console.log("Migration complete: 011_add_income_channels");
}
