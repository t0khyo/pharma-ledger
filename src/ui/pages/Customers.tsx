import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, Search, Pencil, Trash2, User, Phone, FileText, MoreVertical, Eye, ArrowUp, ArrowDown, ArrowUpDown, Users, CreditCard, CheckCircle2, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useSensitive } from "@/contexts/SensitiveContext";
import { toast } from "sonner";
import type { Customer, CustomerInput } from "../../shared/types/customer.types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useNavigate } from "react-router-dom";
import { formatMoney } from "@/utils/formatters";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export default function Customers() {
  const navigate = useNavigate();
  const { showSensitive } = useSensitive();
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState<"ASC" | "DESC">("DESC");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [formData, setFormData] = useState<CustomerInput>({ name: "", phone: "", notes: "" });
  const [saving, setSaving] = useState(false);
  const [lateOnly, setLateOnly] = useState(false);
  const [lateDays, setLateDays] = useState(21);
  const [currentPage, setCurrentPage] = useState(1);
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);

  const debouncedSearch = useDebouncedValue(search, 300);

  const itemsPerPage = 20;

  const { data: customerData, isLoading: loading, refetch: loadCustomers } = useQuery({
    queryKey: ['customers', { search: debouncedSearch, sortBy, sortOrder, lateOnly, lateDays, currentPage }],
    queryFn: async () => {
      const [result, statsResult] = await Promise.all([
        window.api.customers.getAll({ 
          search: debouncedSearch, sortBy, sortOrder, lateOnly, lateDays,
          limit: itemsPerPage,
          offset: (currentPage - 1) * itemsPerPage
        }),
        window.api.customers.getStats({ search: debouncedSearch, lateOnly, lateDays })
      ]);
      
      if (!result.success) throw new Error("Failed to fetch customers");
      
      return {
        customers: result.data || [],
        totalCustomers: result.total || 0,
        stats: statsResult.data || {
          totalCustomers: 0,
          totalDebts: 0,
          totalBalances: 0,
          netBalance: 0,
        }
      };
    }
  });

  const customers = customerData?.customers || [];
  const totalCustomers = customerData?.totalCustomers || 0;
  const stats = customerData?.stats || { totalCustomers: 0, totalDebts: 0, totalBalances: 0, netBalance: 0 };
  const totalPages = Math.ceil(totalCustomers / itemsPerPage);

const handleOpenDialog = (customer?: Customer) => {
    if (customer) {
      setEditingCustomer(customer);
      setFormData({
        name: customer.name,
        phone: customer.phone || "",
        notes: customer.notes || "",
      });
    } else {
      setEditingCustomer(null);
      setFormData({ name: "", phone: "", notes: "" });
    }
    setIsDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;

    setDeleting(true);
    try {
      const result = await window.api.customers.delete(deleteTarget.id);
      if (result.success) {
        toast.success("تم حذف العميل بنجاح");
        setDeleteTarget(null);
        loadCustomers();
      } else {
        toast.error("فشل في حذف العميل");
      }
    } catch {
      toast.error("حدث خطأ أثناء الحذف");
    } finally {
      setDeleting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.name.trim()) {
      toast.error("آسم العميل مطلوب");
      return;
    }

    setSaving(true);
    try {
      let result;
      if (editingCustomer) {
        result = await window.api.customers.update(editingCustomer.id, formData);
      } else {
        result = await window.api.customers.add(formData);
      }

      if (result.success) {
        toast.success(editingCustomer ? "تم تحديث بيانات العميل" : "تم إضافة العميل بنجاح");
        setIsDialogOpen(false);
        loadCustomers();
      } else {
        // Show specific error from backend if available
        toast.error(result.error ? `فشل في حفظ البيانات: ${result.error}` : "فشل في حفظ البيانات");
      }
    } catch (error) {
      console.error(error);
      toast.error("حدث خطأ أثناء الحفظ");
    } finally {
      setSaving(false);
    }
  };

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const result = await window.api.customers.getAll({
        sortBy: "name",
        sortOrder: "ASC",
      });

      if (!result.success) {
        throw new Error(result.error || "Failed to fetch customers");
      }

      const allCustomers = result.data || [];
      if (allCustomers.length === 0) {
        toast.info("لا يوجد عملاء للتصدير");
        return;
      }

      let grandTotal = 0;
      const excelData: Array<Record<string, string | number>> = allCustomers.map(
        (customer) => {
          const rawBalance = customer.balance || 0;
          const total = rawBalance === 0 ? 0 : -rawBalance;
          grandTotal += total;
          return {
            "اسم العميل": customer.name,
            "الإجمالي": total,
          };
        }
      );

      excelData.push({
        "اسم العميل": "الإجمالي",
        "الإجمالي": grandTotal === 0 ? 0 : grandTotal,
      });

      const XLSX = await import("xlsx");
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(excelData);
      ws["!cols"] = [{ wch: 30 }, { wch: 18 }];
      XLSX.utils.book_append_sheet(wb, ws, "Customers");

      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, "0");
      const d = String(now.getDate()).padStart(2, "0");
      const fileName = `Customers_${y}-${m}-${d}.xlsx`;

      XLSX.writeFile(wb, fileName);
      toast.success("تم تصدير بيانات العملاء بنجاح");
    } catch (error) {
      console.error(error);
      toast.error("فشل في تصدير بيانات العملاء");
    } finally {
      setExporting(false);
    }
  };

  const handleSort = (column: string) => {
    setCurrentPage(1);
    if (sortBy === column) {
      setSortOrder(sortOrder === "ASC" ? "DESC" : "ASC");
    } else {
      setSortBy(column);
      setSortOrder("ASC"); // Default to ASC when switching columns
    }
  };

  const SortIcon = ({ column }: { column: string }) => {
    if (sortBy !== column) return <ArrowUpDown className="w-3 h-3 text-muted-foreground/50 ml-1" />;
    return sortOrder === "ASC" 
      ? <ArrowUp className="w-3 h-3 text-primary ml-1" />
      : <ArrowDown className="w-3 h-3 text-primary ml-1" />;
  };
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">العملاء</h1>
          <p className="text-muted-foreground mt-2">إدارة بيانات العملاء وتفاصيل التواصل</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={handleExportExcel}
            disabled={exporting}
            className="gap-2"
          >
            <FileText className="w-4 h-4" />
            {exporting ? "جاري التصدير..." : "تصدير Excel"}
          </Button>
          <Button onClick={() => handleOpenDialog()} className="gap-2">
            <Plus className="w-4 h-4" />
            إضافة عميل
          </Button>
        </div>
      </div>

      {/* Statistics Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">إجمالي العملاء</CardTitle>
            <Users className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {!showSensitive ? (
                <span className="blur-md select-none bg-muted/50 rounded px-2 py-0.5 text-base font-normal">******</span>
              ) : (
                stats.totalCustomers
              )}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">إجمالي الديون</CardTitle>
            <CreditCard className="h-4 w-4 text-rose-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {!showSensitive ? (
                <span className="blur-md select-none bg-muted/50 rounded px-2 py-0.5 text-base">******</span>
              ) : (
                formatMoney(stats.totalDebts)
              )}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">إجمالي الأرصدة</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {!showSensitive ? (
                <span className="blur-md select-none bg-muted/50 rounded px-2 py-0.5 text-base">******</span>
              ) : (
                formatMoney(stats.totalBalances)
              )}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">صافي الرصيد</CardTitle>
            <Scale className={`h-4 w-4 ${stats.netBalance < 0 ? "text-rose-500" : "text-emerald-500"}`} />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {!showSensitive ? (
                <span className="blur-md select-none bg-muted/50 rounded px-2 py-0.5 text-base">******</span>
              ) : (
                stats.netBalance > 0
                  ? `- ${formatMoney(stats.netBalance)}`
                  : formatMoney(Math.abs(stats.netBalance))
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center gap-4 bg-card p-4 rounded-lg border shadow-sm flex-wrap">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input 
            placeholder="بحث باسم العميل أو رقم الهاتف..." 
            className="pr-9"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
          />
        </div>
        
        {/* Late Debts Filter */}
        <div className="flex items-center gap-3 p-2 rounded-lg border bg-muted/30">
          <div className="flex items-center gap-2">
            <Switch
              id="late-debts-filter"
              checked={lateOnly}
              onCheckedChange={(checked) => {
                setLateOnly(checked);
                setCurrentPage(1);
              }}
            />
            <Label htmlFor="late-debts-filter" className="cursor-pointer text-sm font-medium">ديون متأخرة فقط</Label>
          </div>
          {lateOnly && (
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">أكثر من</span>
              <Input
                type="number"
                min={1}
                value={lateDays}
                onChange={(e) => {
                  setLateDays(Math.max(1, parseInt(e.target.value) || 21));
                  setCurrentPage(1);
                }}
                className="w-16 h-8 text-center"
              />
              <span className="text-sm text-muted-foreground">يوم</span>
            </div>
          )}
        </div>
      </div>

      <div className="border rounded-lg bg-card shadow-sm overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[50px]">#</TableHead>
              <TableHead 
                className="cursor-pointer hover:bg-muted/50 transition-colors"
                onClick={() => handleSort('name')}
              >
                <div className="flex items-center">
                  اسم العميل
                  <SortIcon column="name" />
                </div>
              </TableHead>
              <TableHead 
                className="cursor-pointer hover:bg-muted/50 transition-colors"
                onClick={() => handleSort('phone')}
              >
                <div className="flex items-center">
                  رقم الهاتف
                  <SortIcon column="phone" />
                </div>
              </TableHead>
              <TableHead 
                className="cursor-pointer hover:bg-muted/50 transition-colors"
                onClick={() => handleSort('balance')}
              >
                <div className="flex items-center">
                  الرصيد
                  <SortIcon column="balance" />
                </div>
              </TableHead>
              <TableHead>ملاحظات</TableHead>
              <TableHead className="w-[50px]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {customers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-10 text-muted-foreground">
                  {loading ? "جاري التحميل..." : "لا يوجد عملاء"}
                </TableCell>
              </TableRow>
            ) : (
              customers.map((customer, index) => (
                <TableRow 
                  key={customer.id} 
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => navigate(`/customers/${customer.id}`)}
                >
                  <TableCell>{index + 1}</TableCell>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                        <User className="w-4 h-4" />
                      </div>
                      {customer.name}
                    </div>
                  </TableCell>
                  <TableCell>
                    {customer.phone ? (
                      <div className="flex items-center gap-2 dir-ltr text-right">
                        <Phone className="w-3 h-3 text-muted-foreground" />
                        <span className="font-mono text-sm">{customer.phone}</span>
                      </div>
                    ) : (
                      "-"
                    )}
                  </TableCell>
                  <TableCell>
                    <span className={cn(
                      "font-bold",
                      (customer.balance || 0) < 0 ? "text-red-600" : 
                      (customer.balance || 0) > 0 ? "text-green-600" : "text-green-600"
                    )}>
                      {(customer.balance || 0) < 0 
                        ? formatMoney(Math.abs(customer.balance || 0))
                        : (customer.balance || 0) > 0
                        ? `- ${formatMoney(customer.balance || 0)}`
                        : formatMoney(0)
                      }
                    </span>
                  </TableCell>
                  <TableCell>
                     {customer.notes ? (
                      <div className="flex items-center gap-2 max-w-[200px] truncate" title={customer.notes}>
                        <FileText className="w-3 h-3 text-muted-foreground" />
                        <span className="text-sm text-muted-foreground truncate">{customer.notes}</span>
                      </div>
                    ) : (
                      "-"
                    )}
                  </TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          className="h-8 w-8 p-0"
                          aria-label="خيارات العميل"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => navigate(`/customers/${customer.id}`)}>
                          <Eye className="mr-2 h-4 w-4" />
                          عرض التفاصيل
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleOpenDialog(customer)}>
                          <Pencil className="mr-2 h-4 w-4" />
                          تعديل
                        </DropdownMenuItem>
                        <DropdownMenuItem className="text-red-600" onClick={() => setDeleteTarget(customer)}>
                          <Trash2 className="mr-2 h-4 w-4" />
                          حذف
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-2">
          <p className="text-sm text-muted-foreground">
            عرض {(currentPage - 1) * itemsPerPage + 1} إلى {Math.min(currentPage * itemsPerPage, totalCustomers)} من أصل {totalCustomers} عميل
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
              disabled={currentPage === 1}
            >
              السابق
            </Button>
            <div className="text-sm font-medium">
              صفحة {currentPage} من {totalPages}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
              disabled={currentPage === totalPages}
            >
              التالي
            </Button>
          </div>
        </div>
      )}

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingCustomer ? "تعديل بيانات عميل" : "إضافة عميل جديد"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>اسم العميل *</Label>
              <Input 
                value={formData.name}
                onChange={(e) => setFormData({...formData, name: e.target.value})}
                placeholder="أدخل اسم العميل"
              />
            </div>
            <div className="space-y-2">
              <Label>رقم الهاتف</Label>
              <Input 
                value={formData.phone}
                onChange={(e) => setFormData({...formData, phone: e.target.value})}
                placeholder="01xxxxxxxxx"
                className="font-mono direction-ltr text-right"
              />
            </div>
            <div className="space-y-2">
              <Label>ملاحظات</Label>
              <Textarea 
                value={formData.notes}
                onChange={(e) => setFormData({...formData, notes: e.target.value})}
                placeholder="أي ملاحظات إضافية..."
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                إلغاء
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "جاري الحفظ..." : "حفظ"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
        title="حذف العميل"
        description={
          deleteTarget
            ? `سيتم حذف ${deleteTarget.name} وكل سجلاته نهائياً. لا يمكن التراجع.`
            : undefined
        }
        confirmLabel="حذف"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}



