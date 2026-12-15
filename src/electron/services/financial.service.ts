/* eslint-disable @typescript-eslint/no-explicit-any */
import { Database } from "better-sqlite3";
import { v4 as uuidv4 } from "uuid";
import {
  FinancialEntry,
  ExpenseEntry,
  DailyFinancialRow,
  MonthSummary,
  UpsertDailyEntryDTO,
  FinancialEntryWithExpenses,
} from "../../shared/types/financial.types.js";

export class FinancialService {
  constructor(private db: Database) {}

  /**
   * Get all financial entries with their expenses for a date range
   */
  getEntriesForDateRange(
    startDate: string,
    endDate: string
  ): DailyFinancialRow[] {
    // Get all entries in the date range
    const entriesStmt = this.db.prepare(`
      SELECT * FROM financial_entry
      WHERE entry_date >= ? AND entry_date <= ?
      ORDER BY entry_date ASC
    `);
    const entries = entriesStmt.all(startDate, endDate) as FinancialEntry[];

    // Get all expenses for these entries
    const expensesStmt = this.db.prepare(`
      SELECT e.* 
      FROM expense_entry e
      INNER JOIN financial_entry f ON e.entry_id = f.entry_id
      WHERE f.entry_date >= ? AND f.entry_date <= ?
    `);
    const expenses = expensesStmt.all(startDate, endDate) as ExpenseEntry[];

    // Group expenses by entry_id
    const expensesByEntry = new Map<string, ExpenseEntry[]>();
    expenses.forEach((expense) => {
      if (!expensesByEntry.has(expense.entry_id)) {
        expensesByEntry.set(expense.entry_id, []);
      }
      expensesByEntry.get(expense.entry_id)!.push(expense);
    });

    // Convert to DailyFinancialRow format
    return entries.map((entry) => {
      const entryExpenses = expensesByEntry.get(entry.entry_id) || [];
      const expensesMap: Record<string, number> = {};
      let totalExpenses = 0;

      entryExpenses.forEach((exp) => {
        expensesMap[exp.company_id] = exp.amount;
        totalExpenses += exp.amount;
      });

      return {
        date: entry.entry_date,
        income: entry.income,
        cashIncome: entry.cash_income ?? 0,
        walletIncome: entry.wallet_income ?? 0,
        instapayIncome: entry.instapay_income ?? 0,
        expenses: expensesMap,
        totalExpenses,
        netProfit: entry.income - totalExpenses,
      };
    });
  }

  /**
   * Create or update a daily entry with income and expenses
   */
  upsertEntry(data: UpsertDailyEntryDTO): DailyFinancialRow {
    const cashIncome = data.cashIncome || 0;
    const walletIncome = data.walletIncome || 0;
    const instapayIncome = data.instapayIncome || 0;
    const totalIncome = cashIncome + walletIncome + instapayIncome;

    // Start a transaction
    const upsert = this.db.transaction(() => {
      // Check if entry exists
      let entry = this.getEntryByDate(data.date);

      if (entry) {
        // Update existing entry
        const updateStmt = this.db.prepare(`
          UPDATE financial_entry
          SET income = ?,
              cash_income = ?,
              wallet_income = ?,
              instapay_income = ?,
              updated_at = CURRENT_TIMESTAMP
          WHERE entry_id = ?
        `);
        updateStmt.run(
          totalIncome,
          cashIncome,
          walletIncome,
          instapayIncome,
          entry.entry_id
        );

        // Delete existing expenses for this entry
        const deleteExpensesStmt = this.db.prepare(`
          DELETE FROM expense_entry WHERE entry_id = ?
        `);
        deleteExpensesStmt.run(entry.entry_id);
      } else {
        // Create new entry
        const entry_id = uuidv4();
        const insertStmt = this.db.prepare(`
          INSERT INTO financial_entry
            (entry_id, entry_date, income, cash_income, wallet_income, instapay_income)
          VALUES (?, ?, ?, ?, ?, ?)
        `);
        insertStmt.run(
          entry_id,
          data.date,
          totalIncome,
          cashIncome,
          walletIncome,
          instapayIncome
        );
        entry = this.getEntryByDate(data.date)!;
      }

      // Insert new expenses
      if (data.expenses && data.expenses.length > 0) {
        const insertExpenseStmt = this.db.prepare(`
          INSERT INTO expense_entry (expense_id, entry_id, company_id, amount)
          VALUES (?, ?, ?, ?)
        `);

        data.expenses.forEach((expense) => {
          const expense_id = uuidv4();
          insertExpenseStmt.run(
            expense_id,
            entry.entry_id,
            expense.company_id,
            expense.amount
          );
        });
      }

      // Return the updated entry as DailyFinancialRow
      const result = this.getEntriesForDateRange(data.date, data.date);
      return result[0];
    });

    return upsert();
  }

  /**
   * Get entry by date
   */
  private getEntryByDate(date: string): FinancialEntry | null {
    const stmt = this.db.prepare(`
      SELECT * FROM financial_entry WHERE entry_date = ?
    `);
    return stmt.get(date) as FinancialEntry | null;
  }

  /**
   * Format a Date as YYYY-MM-DD in local time
   */
  private formatLocalDate(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  /**
   * Compute the previous financial month range (9th of previous month to 8th of current month)
   */
  private getPreviousMonthRange(startDate: string): {
    prevStart: string;
    prevEnd: string;
  } {
    const [year, month, day] = startDate.split("-").map(Number);
    const prevStart = new Date(year, month - 2, day);
    const prevEnd = new Date(year, month - 1, day - 1);
    return {
      prevStart: this.formatLocalDate(prevStart),
      prevEnd: this.formatLocalDate(prevEnd),
    };
  }

  /**
   * Get the earliest recorded date across financial entries and manual carryovers
   */
  private getEarliestDataDate(): string | null {
    const row = this.db
      .prepare(
        `
        SELECT MIN(d) AS earliest FROM (
          SELECT MIN(entry_date) AS d FROM financial_entry
          UNION ALL
          SELECT MIN(month_start_date) AS d FROM monthly_carryover
        )
      `
      )
      .get() as { earliest: string | null } | undefined;

    return row?.earliest ?? null;
  }

  /**
   * Get carried-over revenue for a month (manual override if set, otherwise previous month's net profit)
   */
  private getCarryoverForMonth(
    startDate: string,
    earliestDate: string | null,
    depth = 0
  ): { amount: number; isManual: boolean } {
    const manual = this.db
      .prepare(
        `SELECT amount FROM monthly_carryover WHERE month_start_date = ?`
      )
      .get(startDate) as { amount: number } | undefined;

    if (manual !== undefined) {
      return { amount: manual.amount, isManual: true };
    }

    if (!earliestDate || depth >= 120) {
      return { amount: 0, isManual: false };
    }

    const { prevStart, prevEnd } = this.getPreviousMonthRange(startDate);
    if (prevEnd < earliestDate) {
      return { amount: 0, isManual: false };
    }

    const prevSummary = this.computeMonthSummary(
      prevStart,
      prevEnd,
      earliestDate,
      depth + 1
    );
    return { amount: prevSummary.netProfit, isManual: false };
  }

  private computeMonthSummary(
    startDate: string,
    endDate: string,
    earliestDate: string | null,
    depth = 0
  ): MonthSummary {
    const rows = this.getEntriesForDateRange(startDate, endDate);

    const dailyIncome = rows.reduce((sum, row) => sum + row.income, 0);
    const totalExpenses = rows.reduce((sum, row) => sum + row.totalExpenses, 0);
    const carryover = this.getCarryoverForMonth(startDate, earliestDate, depth);

    const totalIncome = dailyIncome + carryover.amount;

    return {
      totalIncome,
      totalExpenses,
      netProfit: totalIncome - totalExpenses,
      carriedOverRevenue: carryover.amount,
      isCarryoverManual: carryover.isManual,
      startDate,
      endDate,
    };
  }

  /**
   * Get monthly summary statistics
   */
  getMonthSummary(startDate: string, endDate: string): MonthSummary {
    const earliestDate = this.getEarliestDataDate();
    return this.computeMonthSummary(startDate, endDate, earliestDate);
  }

  /**
   * Save or update a manual carryover override for a month
   */
  upsertCarryover(monthStartDate: string, amount: number): void {
    this.db
      .prepare(
        `
        INSERT INTO monthly_carryover (month_start_date, amount, updated_at)
        VALUES (?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(month_start_date) DO UPDATE SET
          amount = excluded.amount,
          updated_at = CURRENT_TIMESTAMP
      `
      )
      .run(monthStartDate, amount);
  }

  /**
   * Remove manual carryover override so the month reverts to auto-calculation
   */
  resetCarryover(monthStartDate: string): void {
    this.db
      .prepare(`DELETE FROM monthly_carryover WHERE month_start_date = ?`)
      .run(monthStartDate);
  }

  /**
   * Delete entry by date
   */
  deleteEntry(date: string): boolean {
    const entry = this.getEntryByDate(date);
    if (!entry) return false;

    const stmt = this.db.prepare(`
      DELETE FROM financial_entry WHERE entry_id = ?
    `);
    const result = stmt.run(entry.entry_id);
    return result.changes > 0;
  }
}
