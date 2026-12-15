import { useState } from "react";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Pencil, Check, X, RotateCcw } from "lucide-react";
import type { Company } from "src/shared/types/company.types";
import type { DailyFinancialRow } from "src/shared/types/financial.types";

const CARRYOVER_ROW_KEY = "__carryover__";

type IncomeField = "cashIncome" | "walletIncome" | "instapayIncome";

const isIncomeField = (field: string): field is IncomeField =>
  field === "cashIncome" ||
  field === "walletIncome" ||
  field === "instapayIncome";

interface FinancialTableProps {
  dateRange: { start: Date; end: Date };
  companies: Company[];
  data: DailyFinancialRow[];
  carriedOverRevenue: number;
  isCarryoverManual: boolean;
  onRowUpdate: (
    date: string,
    updatedData: {
      cashIncome: number;
      walletIncome: number;
      instapayIncome: number;
      expenses: Record<string, number>;
    }
  ) => void;
  onCarryoverUpdate: (amount: number) => void;
  onCarryoverReset: () => void;
  loading?: boolean;
}

export function FinancialTable({
  dateRange,
  companies,
  data,
  carriedOverRevenue,
  isCarryoverManual,
  onRowUpdate,
  onCarryoverUpdate,
  onCarryoverReset,
  loading,
}: FinancialTableProps) {
  const [editingRow, setEditingRow] = useState<string | null>(null);
  const [tempData, setTempData] = useState<{
    cashIncome: number;
    walletIncome: number;
    instapayIncome: number;
    expenses: Record<string, number>;
  } | null>(null);
  const [tempCarryover, setTempCarryover] = useState<string>("0");

  // Generate all dates in range
  const generateDateRange = () => {
    const dates: string[] = [];
    const current = new Date(dateRange.start);
    const end = new Date(dateRange.end);

    while (current <= end) {
      // Use local date format to avoid timezone issues
      const year = current.getFullYear();
      const month = String(current.getMonth() + 1).padStart(2, '0');
      const day = String(current.getDate()).padStart(2, '0');
      dates.push(`${year}-${month}-${day}`);
      current.setDate(current.getDate() + 1);
    }

    return dates;
  };

  const allDates = generateDateRange();

  // Create a map of data by date for quick lookup
  const dataByDate = new Map<string, DailyFinancialRow>();
  data.forEach((row) => {
    dataByDate.set(row.date, row);
  });

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr + "T00:00:00");
    const day = date.getDate();
    const month = date.getMonth() + 1;
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
  };

  const formatCurrency = (amount: number) => {
    return `${new Intl.NumberFormat("en-US").format(amount)} ج.م`;
  };

  const handleEditClick = (row: DailyFinancialRow) => {
    setEditingRow(row.date);
    setTempData({
      cashIncome: row.cashIncome ?? 0,
      walletIncome: row.walletIncome ?? 0,
      instapayIncome: row.instapayIncome ?? 0,
      expenses: { ...row.expenses },
    });
  };

  const handleCancelClick = () => {
    setEditingRow(null);
    setTempData(null);
  };

  const handleSaveClick = (date: string) => {
    if (tempData) {
      onRowUpdate(date, tempData);
      setEditingRow(null);
      setTempData(null);
    }
  };

  const handleCarryoverEditClick = () => {
    setEditingRow(CARRYOVER_ROW_KEY);
    setTempData(null);
    setTempCarryover(String(carriedOverRevenue));
  };

  const handleCarryoverSaveClick = () => {
    const parsed = tempCarryover.trim() === "" ? 0 : parseFloat(tempCarryover);
    if (isNaN(parsed)) return;
    onCarryoverUpdate(parsed);
    setEditingRow(null);
  };

  const handleInputChange = (field: IncomeField | string, value: string) => {
    if (!tempData) return;

    // Convert to number, allow empty string during typing
    const numValue = value === "" ? 0 : parseFloat(value);
    if (isNaN(numValue)) return; // Should be handled by input type, but safety check

    if (isIncomeField(field)) {
      setTempData({ ...tempData, [field]: numValue });
    } else {
      setTempData({
        ...tempData,
        expenses: { ...tempData.expenses, [field]: numValue },
      });
    }
  };

  const renderEditableCell = (
    value: number,
    date: string,
    field: IncomeField | string
  ) => {
    const isEditing = editingRow === date;

    if (isEditing && tempData) {
      const currentValue = isIncomeField(field)
        ? tempData[field] || 0
        : tempData.expenses[field] || 0;

      return (
        <Input
          type="number"
          min="0"
          className="w-full h-8 text-right px-2"
          value={currentValue || ""}
          onChange={(e) => handleInputChange(field, e.target.value)}
          autoFocus={field === "cashIncome"}
        />
      );
    }

    return (
      <div className="px-2 py-1 min-h-[2rem] flex items-center justify-start cursor-default">
        {value}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        جاري التحميل...
      </div>
    );
  }

  return (
    <div className="border rounded-lg overflow-hidden relative">
      <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
        <table className="w-full caption-bottom text-sm">
          <TableHeader className="sticky top-0 bg-background z-30 shadow-sm">
            <TableRow>
              <TableHead className="text-right font-bold w-28">التاريخ</TableHead>
              <TableHead className="text-right font-bold w-28 bg-blue-100 dark:bg-blue-900/50">كاش</TableHead>
              <TableHead className="text-right font-bold w-28 bg-blue-100 dark:bg-blue-900/50">محفظة</TableHead>
              <TableHead className="text-right font-bold w-28 bg-blue-100 dark:bg-blue-900/50">انستاباي</TableHead>
              <TableHead className="text-right font-bold w-32 bg-blue-200 dark:bg-blue-900/70">الإيرادات</TableHead>
              {companies.map((company, index) => (
                <TableHead
                  key={company.company_id}
                  className={`text-right font-bold w-32 ${index % 2 === 0 ? 'bg-gray-100 dark:bg-gray-800' : 'bg-white dark:bg-gray-900'}`}
                >
                  {company.company_name}
                </TableHead>
              ))}
              <TableHead className="text-right font-bold w-32 bg-yellow-100 dark:bg-yellow-900/50">
                إجمالي المصروفات
              </TableHead>
              <TableHead className="text-right font-bold w-32 bg-green-100 dark:bg-green-900/50">
                صافي الربح
              </TableHead>
              <TableHead className="text-center font-bold w-24 sticky left-0 bg-background z-20">إجراءات</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow
              className={`group transition-all duration-200 ${
                editingRow === CARRYOVER_ROW_KEY
                  ? "bg-background shadow-2xl ring-2 ring-primary z-20 relative"
                  : "bg-indigo-50/60 dark:bg-indigo-950/30 hover:bg-indigo-100/60 dark:hover:bg-indigo-950/50"
              }`}
            >
              <TableCell className="font-semibold text-right">
                <div className="flex items-center gap-2">
                  <span>الإيرادات المرحّلة من الشهر الماضي</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-normal ${
                      isCarryoverManual
                        ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {isCarryoverManual ? "يدوي" : "تلقائي"}
                  </span>
                </div>
              </TableCell>
              {["cash", "wallet", "instapay"].map((channel) => (
                <TableCell
                  key={channel}
                  className={`text-right text-muted-foreground ${
                    editingRow === CARRYOVER_ROW_KEY
                      ? ""
                      : "bg-blue-50 dark:bg-blue-900/20"
                  }`}
                >
                  —
                </TableCell>
              ))}
              <TableCell
                className={`text-right font-medium ${
                  editingRow === CARRYOVER_ROW_KEY ? "" : "bg-blue-100 dark:bg-blue-900/40"
                }`}
              >
                {editingRow === CARRYOVER_ROW_KEY ? (
                  <Input
                    type="number"
                    className="w-full h-8 text-right px-2"
                    value={tempCarryover}
                    onChange={(e) => setTempCarryover(e.target.value)}
                    autoFocus
                  />
                ) : (
                  <div className="px-2 py-1 min-h-[2rem] flex items-center justify-start cursor-default">
                    {carriedOverRevenue}
                  </div>
                )}
              </TableCell>
              {companies.map((company, index) => (
                <TableCell
                  key={company.company_id}
                  className={`text-right text-muted-foreground ${
                    editingRow !== CARRYOVER_ROW_KEY && index % 2 === 0
                      ? "bg-gray-50 dark:bg-gray-800/50"
                      : ""
                  }`}
                >
                  —
                </TableCell>
              ))}
              <TableCell
                className={`font-medium text-right text-muted-foreground ${
                  editingRow === CARRYOVER_ROW_KEY ? "" : "bg-yellow-50 dark:bg-yellow-900/20"
                }`}
              >
                —
              </TableCell>
              <TableCell
                className={`font-bold text-right ${
                  editingRow !== CARRYOVER_ROW_KEY ? "bg-green-50 dark:bg-green-900/20" : ""
                } ${carriedOverRevenue >= 0 ? "text-green-600" : "text-red-600"}`}
              >
                {formatCurrency(carriedOverRevenue)}
              </TableCell>
              <TableCell
                className={`text-center sticky left-0 z-10 transition-colors ${
                  editingRow === CARRYOVER_ROW_KEY
                    ? "bg-background"
                    : "bg-background/95 backdrop-blur-sm"
                }`}
              >
                {editingRow === CARRYOVER_ROW_KEY ? (
                  <div className="flex items-center justify-center gap-1 animate-in fade-in zoom-in duration-200">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-green-600 hover:text-green-700 hover:bg-green-100"
                      onClick={handleCarryoverSaveClick}
                    >
                      <Check className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-red-600 hover:text-red-700 hover:bg-red-100"
                      onClick={handleCancelClick}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center justify-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity duration-200"
                      onClick={handleCarryoverEditClick}
                      disabled={editingRow !== null && editingRow !== CARRYOVER_ROW_KEY}
                      title="تعديل الإيرادات المرحّلة"
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    {isCarryoverManual && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-amber-600 hover:text-amber-700 hover:bg-amber-100 opacity-0 group-hover:opacity-100 transition-opacity duration-200"
                        onClick={onCarryoverReset}
                        disabled={editingRow !== null}
                        title="إعادة للحساب التلقائي من الشهر الماضي"
                      >
                        <RotateCcw className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                )}
              </TableCell>
            </TableRow>
            {allDates.map((date) => {
              const row = dataByDate.get(date) || {
                date,
                income: 0,
                cashIncome: 0,
                walletIncome: 0,
                instapayIncome: 0,
                expenses: {},
                totalExpenses: 0,
                netProfit: 0,
              };

              const isEditing = editingRow === date;

              return (
                <TableRow 
                  key={date} 
                  className={`group transition-all duration-200 ${
                    isEditing 
                      ? "bg-background shadow-2xl ring-2 ring-primary z-20 relative" 
                      : "hover:bg-muted/50"
                  }`}
                >
                  <TableCell className="font-medium text-right">
                    {formatDate(date)}
                  </TableCell>
                  <TableCell className={`text-right ${isEditing ? "" : "bg-blue-50 dark:bg-blue-900/20"}`}>
                    {renderEditableCell(row.cashIncome ?? 0, date, "cashIncome")}
                  </TableCell>
                  <TableCell className={`text-right ${isEditing ? "" : "bg-blue-50 dark:bg-blue-900/20"}`}>
                    {renderEditableCell(row.walletIncome ?? 0, date, "walletIncome")}
                  </TableCell>
                  <TableCell className={`text-right ${isEditing ? "" : "bg-blue-50 dark:bg-blue-900/20"}`}>
                    {renderEditableCell(row.instapayIncome ?? 0, date, "instapayIncome")}
                  </TableCell>
                  <TableCell className={`font-medium text-right ${isEditing ? "" : "bg-blue-100 dark:bg-blue-900/40"}`}>
                    {formatCurrency(
                      isEditing && tempData
                        ? tempData.cashIncome +
                            tempData.walletIncome +
                            tempData.instapayIncome
                        : row.income
                    )}
                  </TableCell>
                  {companies.map((company, index) => (
                    <TableCell 
                      key={company.company_id} 
                      className={`text-right ${
                        !isEditing && index % 2 === 0 ? 'bg-gray-50 dark:bg-gray-800/50' : ''
                      }`}
                    >
                      {renderEditableCell(
                        row.expenses[company.company_id] || 0,
                        date,
                        company.company_id
                      )}
                    </TableCell>
                  ))}
                  <TableCell className={`font-medium text-right ${isEditing ? "" : "bg-yellow-50 dark:bg-yellow-900/20"}`}>
                    {formatCurrency(row.totalExpenses)}
                  </TableCell>
                  <TableCell
                    className={`font-bold text-right ${
                      !isEditing ? "bg-green-50 dark:bg-green-900/20" : ""
                    } ${
                      row.netProfit >= 0 ? "text-green-600" : "text-red-600"
                    }`}
                  >
                    {formatCurrency(row.netProfit)}
                  </TableCell>
                  <TableCell className={`text-center sticky left-0 z-10 transition-colors ${
                      isEditing ? "bg-background" : "bg-background/95 backdrop-blur-sm"
                  }`}>
                    {isEditing ? (
                      <div className="flex items-center justify-center gap-1 animate-in fade-in zoom-in duration-200">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-green-600 hover:text-green-700 hover:bg-green-100"
                          onClick={() => handleSaveClick(date)}
                        >
                          <Check className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-red-600 hover:text-red-700 hover:bg-red-100"
                          onClick={handleCancelClick}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ) : (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity duration-200"
                        onClick={() => handleEditClick(row)}
                        disabled={editingRow !== null && editingRow !== date}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </table>
      </div>
    </div>
  );
}
