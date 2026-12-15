import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import type { EmailSettings, BackupStatus } from "../../shared/types/settings.types";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Loader2, Mail, Save, AlertCircle, Database, RefreshCw } from "lucide-react";

export default function Settings() {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [runningBackup, setRunningBackup] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);
  const [backupStatus, setBackupStatus] = useState<BackupStatus | null>(null);
  
  const [settings, setSettings] = useState<EmailSettings>({
    backup_enabled: "false",
    backup_email_recipient: "",
    backup_email_sender: "Pharma Ledger",
    backup_smtp_host: "smtp.gmail.com",
    backup_smtp_port: "587",
    backup_smtp_user: "",
    backup_smtp_pass: "",
    local_backup_path: "",
  });

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const [data, status] = await Promise.all([
        window.api.settings.get(),
        window.api.settings.getBackupStatus(),
      ]);
      // Merge with defaults to ensure all fields exist
      setSettings(prev => ({ ...prev, ...data }));
      setBackupStatus(status);
    } catch (error) {
      toast.error("فشل في تحميل الإعدادات");
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (field: keyof EmailSettings, value: string) => {
    setSettings(prev => ({ ...prev, [field]: value }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await window.api.settings.save(settings);
      toast.success("تم حفظ الإعدادات بنجاح");
    } catch {
      toast.error("فشل في حفظ الإعدادات");
    } finally {
      setSaving(false);
    }
  };

  const handleTestEmail = async () => {
    setTesting(true);
    setTestError(null);
    try {
      const result = await window.api.settings.testEmail({
        host: settings.backup_smtp_host,
        port: settings.backup_smtp_port,
        user: settings.backup_smtp_user,
        pass: settings.backup_smtp_pass,
        sender: settings.backup_email_sender,
        recipient: settings.backup_email_recipient
      });

      if (result.success) {
        toast.success("تم الإرسال بنجاح!");
        setBackupStatus(await window.api.settings.getBackupStatus());
      } else {
        const errorMsg = result.error || "خطأ غير معروف";
        setTestError(errorMsg);
        toast.error(`فشل الإرسال`);
      }
    } catch (error) {
      setTestError(String(error));
      toast.error("حدث خطأ أثناء إرسال النسخة الإحتياطية");
    } finally {
      setTesting(false);
    }
  };

  const formatBackupDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  const handleBackupNow = async () => {
    setRunningBackup(true);
    try {
      const result = await window.api.settings.runBackup();
      if (!result.success) {
        toast.error("فشل إنشاء النسخة الاحتياطية");
        return;
      }

      if (result.emailError) {
        toast.warning("تم الحفظ محلياً، لكن فشل إرسال البريد الإلكتروني");
      } else if (result.emailSent) {
        toast.success("تم إنشاء النسخة الاحتياطية وإرسالها بالبريد");
      } else {
        toast.success("تم إنشاء النسخة الاحتياطية محلياً");
      }

      setBackupStatus(await window.api.settings.getBackupStatus());
    } catch (error) {
      console.error(error);
      toast.error("حدث خطأ أثناء النسخة الاحتياطية");
    } finally {
      setRunningBackup(false);
    }
  };

  const handleSelectFolder = async () => {
    try {
      const result = await window.api.settings.selectBackupFolder();
      if (result.success && result.path) {
        handleChange("local_backup_path", result.path);
        toast.success("تم اختيار المجلد بنجاح");
      }
    } catch {
      toast.error("فشل في اختيار المجلد");
    }
  };

  const handleUseDefaultFolder = () => {
    handleChange("local_backup_path", "");
    toast.success("سيتم استخدام المجلد الافتراضي");
  };

  if (loading) {
    return <div className="flex justify-center p-8"><Loader2 className="animate-spin" /></div>;
  }

  return (
    <div className="space-y-6 w-full h-full pb-10">
      <div>
        <h1 className="text-3xl font-bold">الإعدادات</h1>
        <p className="text-muted-foreground">تكوين النسخ الاحتياطي عبر البريد الإلكتروني</p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <CardTitle>النسخ الاحتياطي التلقائي</CardTitle>
              <CardDescription>ارسال نسخة من قاعدة البيانات يومياً إلى بريدك الإلكتروني</CardDescription>
            </div>
            <div className="flex items-center space-x-2 space-x-reverse">
              <Label htmlFor="backup-enabled">تفعيل النسخ الاحتياطي</Label>
              <Switch 
                id="backup-enabled"
                checked={settings.backup_enabled === "true"}
                onCheckedChange={(checked: boolean) => handleChange("backup_enabled", String(checked))}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>اسم المرسل (Sender Name)</Label>
              <Input 
                value={settings.backup_email_sender} 
                onChange={(e) => handleChange("backup_email_sender", e.target.value)}
                placeholder="Pharma Ledger"
              />
            </div>
            <div className="space-y-2">
              <Label>البريد المستقبل (Recipient Email)</Label>
              <Input 
                value={settings.backup_email_recipient} 
                onChange={(e) => handleChange("backup_email_recipient", e.target.value)}
                placeholder="your-email@example.com"
                className="direction-ltr text-left"
              />
            </div>
          </div>

          <div className="border-t pt-4 mt-4">
             <h3 className="font-semibold mb-4 text-sm text-muted-foreground">إعدادات خادوم البريد SMTP</h3>
             <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
               <div className="space-y-2">
                 <Label>المضيف (SMTP Host)</Label>
                 <Input 
                   value={settings.backup_smtp_host} 
                   onChange={(e) => handleChange("backup_smtp_host", e.target.value)}
                   placeholder="smtp.gmail.com"
                   className="direction-ltr text-left"
                 />
               </div>
               <div className="space-y-2">
                 <Label>المنفذ (Port)</Label>
                 <Input 
                   value={settings.backup_smtp_port} 
                   onChange={(e) => handleChange("backup_smtp_port", e.target.value)}
                   placeholder="587"
                   className="direction-ltr text-left"
                 />
               </div>
               <div className="space-y-2">
                 <Label>اسم المستخدم / البريد (User)</Label>
                 <Input 
                   value={settings.backup_smtp_user} 
                   onChange={(e) => handleChange("backup_smtp_user", e.target.value)}
                   placeholder="sender@gmail.com"
                   className="direction-ltr text-left"
                 />
               </div>
               <div className="space-y-2">
                 <Label>كلمة المرور / App Password</Label>
                 <Input 
                   type="password"
                   value={settings.backup_smtp_pass} 
                   onChange={(e) => handleChange("backup_smtp_pass", e.target.value)}
                   placeholder="••••••••"
                   className="direction-ltr text-left"
                 />
               </div>
             </div>
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <Button variant="outline" onClick={handleTestEmail} disabled={testing || !settings.backup_smtp_user}>
              اختبار الاتصال وإرسال نسخة
              {testing ? <Loader2 className="w-4 h-4 animate-spin ml-2" /> : <Mail className="w-4 h-4 ml-2" />}
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              حفظ الإعدادات
              {saving ? <Loader2 className="w-4 h-4 animate-spin ml-2" /> : <Save className="w-4 h-4 ml-2" />}
            </Button>
          </div>
          
          {testError && (
            <Alert variant="destructive" className="mt-4">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>فشل الاتصال</AlertTitle>
              <AlertDescription className="dir-ltr text-left font-mono text-xs mt-1">
                {testError}
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>النسخ الاحتياطي المحلي</CardTitle>
          <CardDescription>حدد مجلد لحفظ النسخ الاحتياطية المحلية تلقائياً</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/30 px-3 py-2 text-sm">
            <span
              className={`flex items-center gap-2 ${
                backupStatus?.lastLocalBackupAt ? "" : "text-destructive"
              }`}
            >
              <Database className="h-4 w-4" />
              {backupStatus?.lastLocalBackupAt
                ? `آخر نسخة احتياطية: ${formatBackupDate(backupStatus.lastLocalBackupAt)}`
                : "لم يتم إنشاء نسخة احتياطية بعد"}
            </span>
            {backupStatus?.lastEmailBackupDate && (
              <span className="text-xs text-muted-foreground">
                آخر إرسال بالبريد: {backupStatus.lastEmailBackupDate}
              </span>
            )}
          </div>

          <div className="space-y-2">
            <Label>مجلد النسخ الاحتياطية المحلية</Label>
            <div className="flex gap-2">
              <Input 
                value={settings.local_backup_path || "المجلد الافتراضي (AppData/Pharma Ledger/backup)"} 
                readOnly
                className="flex-1 direction-ltr text-left"
                placeholder="اختر مجلداً أو استخدم الافتراضي"
              />
              <Button variant="outline" onClick={handleSelectFolder}>
                تصفح
              </Button>
              {settings.local_backup_path && (
                <Button variant="outline" onClick={handleUseDefaultFolder}>
                  استخدام الافتراضي
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {settings.local_backup_path 
                ? "المجلد المخصص سيستخدم لحفظ النسخ الاحتياطية" 
                : "سيتم حفظ النسخ الاحتياطية في المجلد الافتراضي الذي لا يُحذف عند تحديث التطبيق"
              }
            </p>
          </div>

          <div className="flex flex-wrap justify-end gap-3 pt-4">
            <Button variant="outline" onClick={handleBackupNow} disabled={runningBackup}>
              نسخ احتياطي الآن
              {runningBackup ? (
                <Loader2 className="w-4 h-4 animate-spin ml-2" />
              ) : (
                <RefreshCw className="w-4 h-4 ml-2" />
              )}
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              حفظ الإعدادات
              {saving ? <Loader2 className="w-4 h-4 animate-spin ml-2" /> : <Save className="w-4 h-4 ml-2" />}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
