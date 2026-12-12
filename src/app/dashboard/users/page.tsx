"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Trash2, Edit, User, ShieldAlert, ShieldCheck, Ban, RotateCcw, MessageCircle, UserPlus, CalendarClock, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { formatWhatsappDisplay, whatsappHref } from "@/lib/support-contact";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface UserProfile {
    id: string;
    name: string | null;
    email: string;
    // Nomor WA kontak user (F1.1). Hanya dikirim ke superadmin oleh API.
    whatsappNumber: string | null;
    role: "SUPERADMIN" | "USER";
    status: "ACTIVE" | "SUSPENDED";
    createdAt: string;
    subscription?: {
        plan?: { id: string; code: string; name: string } | null;
        status?: string;
        endsAt?: string | null;
    } | null;
    _count?: {
        sessions: number;
    }
}

interface PlanOption {
    id: string;
    code: string;
    name: string;
    isActive: boolean;
}

type DurationChoice = "1w" | "1m" | "3m" | "1y" | "custom";

const DURATION_OPTIONS: Array<{ value: DurationChoice; label: string }> = [
    { value: "1w", label: "1 minggu" },
    { value: "1m", label: "1 bulan" },
    { value: "3m", label: "3 bulan" },
    { value: "1y", label: "1 tahun" },
    { value: "custom", label: "Tanggal kustom" },
];

function computeEndsAt(choice: DurationChoice, customDate: string): string | null {
    if (choice === "custom") {
        if (!customDate) return null;
        const parsed = new Date(`${customDate}T23:59:59`);
        return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
    }
    const date = new Date();
    if (choice === "1w") date.setDate(date.getDate() + 7);
    else if (choice === "1m") date.setMonth(date.getMonth() + 1);
    else if (choice === "3m") date.setMonth(date.getMonth() + 3);
    else if (choice === "1y") date.setFullYear(date.getFullYear() + 1);
    else return null;
    return date.toISOString();
}

function formatDateLabel(value: string | null | undefined) {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? null
        : date.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

export default function UsersPage() {
    const [users, setUsers] = useState<UserProfile[]>([]);
    const [loading, setLoading] = useState(true);
    const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
    const [statusUser, setStatusUser] = useState<UserProfile | null>(null);
    const [statusChanging, setStatusChanging] = useState(false);

    // Form state
    const [formData, setFormData] = useState({
        name: "",
        email: "",
        password: "",
        role: "USER"
    });

    // Buat akun lengkap dengan paket dan masa berlaku.
    const [plans, setPlans] = useState<PlanOption[]>([]);
    const [createOpen, setCreateOpen] = useState(false);
    const [createForm, setCreateForm] = useState({
        name: "",
        email: "",
        password: "",
        planId: "",
        duration: "1m" as DurationChoice,
        customDate: "",
        reason: "",
    });
    const [creating, setCreating] = useState(false);
    const [createdPassword, setCreatedPassword] = useState<string | null>(null);

    // Atur paket & masa berlaku untuk user yang sudah ada.
    const [planUser, setPlanUser] = useState<UserProfile | null>(null);
    const [planForm, setPlanForm] = useState({
        planId: "",
        duration: "1m" as DurationChoice,
        customDate: "",
        reason: "",
    });
    const [planSaving, setPlanSaving] = useState(false);

    useEffect(() => {
        fetch("/api/admin/plans", { cache: "no-store" })
            .then(async (res) => {
                if (!res.ok) return;
                const body = await res.json();
                setPlans(((body?.data ?? []) as PlanOption[]).filter((plan) => plan.isActive));
            })
            .catch(() => undefined);
    }, []);

    useEffect(() => {
        fetchUsers();
    }, []);

    const fetchUsers = async () => {
        try {
            const res = await fetch("/api/users");
            if (res.ok) {
                const responseData = await res.json();
                setUsers(responseData?.data || []);
            } else if (res.status === 403) {
                toast.error("Unauthorized. Only Super Admin can view users.");
            }
        } catch (error) {
            console.error("Failed to fetch users", error);
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingUser) return;

        try {
            const res = await fetch(`/api/users/${editingUser.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(formData)
            });

            if (res.ok) {
                toast.success("User updated");
                setEditingUser(null);
                setFormData({ name: "", email: "", password: "", role: "USER" });
                fetchUsers();
            } else {
                const error = await res.json();
                toast.error(getApiErrorMessage(error, "Operation failed"));
            }
        } catch {
            toast.error("Operation failed");
        }
    };

    const handleCreateAccount = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!createForm.planId) {
            toast.error("Pilih paket terlebih dahulu.");
            return;
        }
        const endsAt = computeEndsAt(createForm.duration, createForm.customDate);
        if (!endsAt) {
            toast.error("Isi tanggal berakhir yang valid.");
            return;
        }
        setCreating(true);
        try {
            const res = await fetch("/api/admin/users", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: createForm.name.trim(),
                    email: createForm.email.trim().toLowerCase(),
                    ...(createForm.password ? { password: createForm.password } : {}),
                    planId: createForm.planId,
                    endsAt,
                    reason: createForm.reason.trim(),
                })
            });
            const body = await res.json().catch(() => null);
            if (!res.ok) throw new Error(getApiErrorMessage(body, "Akun gagal dibuat"));
            setCreatedPassword(body?.data?.initialPassword ?? null);
            toast.success(body?.data?.emailSent === false
                ? "Akun dibuat, tapi email kredensial gagal terkirim. Bagikan kredensial secara manual."
                : "Akun dibuat dan kredensial dikirim ke email tenant.");
            setCreateOpen(false);
            setCreateForm({ name: "", email: "", password: "", planId: "", duration: "1m", customDate: "", reason: "" });
            fetchUsers();
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Akun gagal dibuat");
        } finally {
            setCreating(false);
        }
    };

    const handleSetPlan = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!planUser || !planForm.planId) return;
        const endsAt = computeEndsAt(planForm.duration, planForm.customDate);
        if (!endsAt) {
            toast.error("Isi tanggal berakhir yang valid.");
            return;
        }
        setPlanSaving(true);
        try {
            const res = await fetch(`/api/admin/subscriptions/${planUser.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    planId: planForm.planId,
                    status: "ACTIVE",
                    endsAt,
                    reason: planForm.reason.trim(),
                })
            });
            const body = await res.json().catch(() => null);
            if (!res.ok) throw new Error(getApiErrorMessage(body, "Pengaturan paket gagal disimpan"));
            toast.success("Paket dan masa berlaku diperbarui");
            setPlanUser(null);
            fetchUsers();
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Pengaturan paket gagal disimpan");
        } finally {
            setPlanSaving(false);
        }
    };

    const [deleteId, setDeleteId] = useState<string | null>(null);

    const handleDelete = async (id: string) => {
        setDeleteId(id);
    };

    const confirmDelete = async () => {
        if (!deleteId) return;

        try {
            const res = await fetch(`/api/users/${deleteId}`, { method: "DELETE" });
            const data = await res.json().catch(() => null);
            if (res.ok) {
                toast.success("User deleted");
                fetchUsers();
            } else {
                toast.error(getApiErrorMessage(data, "Failed to delete user"));
            }
        } catch {
            toast.error("Failed to delete user");
        } finally {
            setDeleteId(null);
        }
    };

    const confirmStatusChange = async () => {
        if (!statusUser || statusChanging) return;

        const nextStatus = statusUser.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
        setStatusChanging(true);

        try {
            const res = await fetch(`/api/users/${statusUser.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status: nextStatus }),
            });

            if (res.ok) {
                toast.success(nextStatus === "SUSPENDED" ? "User suspended" : "User reactivated");
                await fetchUsers();
            } else {
                const error = await res.json();
                toast.error(getApiErrorMessage(error, "Failed to update account status"));
            }
        } catch {
            toast.error("Failed to update account status");
        } finally {
            setStatusChanging(false);
            setStatusUser(null);
        }
    };

    const getRoleIcon = (role: string) => {
        switch (role) {
            case "SUPERADMIN": return <ShieldAlert className="h-4 w-4 text-red-500" />;
            case "USER": return <ShieldCheck className="h-4 w-4 text-[var(--pp-ink)]" />;
            default: return <User className="h-4 w-4 text-gray-500" />;
        }
    };

    if (loading) return <div className="p-8 text-center text-muted-foreground">Loading...</div>;

    // TODO: Improve RBAC check here if strictly needed, but API protects it.
    // If empty list and not loading, likely unauthorized or empty.

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div>
                    <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
                        <UsersIcon className="h-5 w-5 sm:h-6 sm:w-6" /> User Management
                    </h1>
                    <p className="text-sm text-muted-foreground">Manage users and roles</p>
                </div>
                <Button className="min-h-11" onClick={() => { setCreatedPassword(null); setCreateOpen(true); }}>
                    <UserPlus className="h-4 w-4 mr-1.5" /> Buat akun
                </Button>
            </div>

            {/* Buat akun baru lengkap dengan paket dan masa berlaku. */}
            {createOpen && (
                <Card className="border-2 border-primary/20">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2"><UserPlus className="h-5 w-5" /> Buat akun baru</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={handleCreateAccount} className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor="create-name">Nama</Label>
                                    <Input id="create-name" value={createForm.name} onChange={e => setCreateForm({ ...createForm, name: e.target.value })} required minLength={2} />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="create-email">Email</Label>
                                    <Input id="create-email" type="email" value={createForm.email} onChange={e => setCreateForm({ ...createForm, email: e.target.value })} required />
                                </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor="create-password">Kata sandi awal</Label>
                                    <Input id="create-password" type="text" autoComplete="off" value={createForm.password} onChange={e => setCreateForm({ ...createForm, password: e.target.value })} placeholder="Kosongkan untuk dibuatkan otomatis" />
                                    <p className="text-xs text-muted-foreground">Kosongkan dan kata sandi akan dibuatkan otomatis, dikirim ke email tenant, dan ditampilkan sekali di sini.</p>
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="create-plan">Paket</Label>
                                    <Select value={createForm.planId} onValueChange={(v: string) => setCreateForm({ ...createForm, planId: v })}>
                                        <SelectTrigger id="create-plan"><SelectValue placeholder="Pilih paket" /></SelectTrigger>
                                        <SelectContent>
                                            {plans.map(plan => (
                                                <SelectItem key={plan.id} value={plan.id}>{plan.name} ({plan.code})</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor="create-duration">Masa berlaku</Label>
                                    <Select value={createForm.duration} onValueChange={(v: string) => setCreateForm({ ...createForm, duration: v as DurationChoice })}>
                                        <SelectTrigger id="create-duration"><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            {DURATION_OPTIONS.map(option => (
                                                <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                {createForm.duration === "custom" && (
                                    <div className="space-y-2">
                                        <Label htmlFor="create-custom-date">Berlaku sampai</Label>
                                        <Input id="create-custom-date" type="date" value={createForm.customDate} onChange={e => setCreateForm({ ...createForm, customDate: e.target.value })} required />
                                    </div>
                                )}
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="create-reason">Alasan (tercatat di riwayat)</Label>
                                <Input id="create-reason" value={createForm.reason} onChange={e => setCreateForm({ ...createForm, reason: e.target.value })} required minLength={3} placeholder="Contoh: Aktivasi manual pelanggan walk-in" />
                            </div>
                            <div className="flex justify-end gap-2">
                                <Button type="button" variant="ghost" className="min-h-11" onClick={() => setCreateOpen(false)}>Cancel</Button>
                                <Button type="submit" className="min-h-11" disabled={creating}>
                                    {creating ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : null}
                                    Buat akun
                                </Button>
                            </div>
                        </form>
                    </CardContent>
                </Card>
            )}

            {/* Kata sandi awal hanya ditampilkan sekali. */}
            {createdPassword && (
                <Card className="border-2 border-amber-300 bg-amber-50">
                    <CardContent className="p-4 space-y-1">
                        <p className="font-semibold text-amber-800">Kata sandi awal tenant (tampilkan sekali)</p>
                        <p className="font-mono text-lg break-all text-amber-900">{createdPassword}</p>
                        <p className="text-xs text-amber-700">Bagikan ke tenant dan minta ia mengganti kata sandi setelah masuk pertama kali. Teks ini tidak akan ditampilkan lagi.</p>
                    </CardContent>
                </Card>
            )}

            {/* Atur paket & masa berlaku tenant yang sudah ada. */}
            {planUser && (
                <Card className="border-2 border-primary/20">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2"><CalendarClock className="h-5 w-5" /> Atur paket & masa berlaku</CardTitle>
                        <p className="text-sm text-muted-foreground">{planUser.name || planUser.email}</p>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={handleSetPlan} className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor="plan-plan">Paket</Label>
                                    <Select value={planForm.planId} onValueChange={(v: string) => setPlanForm({ ...planForm, planId: v })}>
                                        <SelectTrigger id="plan-plan"><SelectValue placeholder="Pilih paket" /></SelectTrigger>
                                        <SelectContent>
                                            {plans.map(plan => (
                                                <SelectItem key={plan.id} value={plan.id}>{plan.name} ({plan.code})</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="plan-duration">Masa berlaku</Label>
                                    <Select value={planForm.duration} onValueChange={(v: string) => setPlanForm({ ...planForm, duration: v as DurationChoice })}>
                                        <SelectTrigger id="plan-duration"><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            {DURATION_OPTIONS.map(option => (
                                                <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                            {planForm.duration === "custom" && (
                                <div className="space-y-2">
                                    <Label htmlFor="plan-custom-date">Berlaku sampai</Label>
                                    <Input id="plan-custom-date" type="date" value={planForm.customDate} onChange={e => setPlanForm({ ...planForm, customDate: e.target.value })} required />
                                </div>
                            )}
                            <div className="space-y-2">
                                <Label htmlFor="plan-reason">Alasan (tercatat di riwayat)</Label>
                                <Input id="plan-reason" value={planForm.reason} onChange={e => setPlanForm({ ...planForm, reason: e.target.value })} required minLength={3} placeholder="Contoh: Perpanjangan manual 3 bulan" />
                            </div>
                            <p className="text-xs text-muted-foreground">
                                Perubahan paket membuka kunci harga lama, menyesuaikan batas nomor WhatsApp, dan memuat ulang sesi tenant.
                            </p>
                            <div className="flex justify-end gap-2">
                                <Button type="button" variant="ghost" className="min-h-11" onClick={() => setPlanUser(null)}>Cancel</Button>
                                <Button type="submit" className="min-h-11" disabled={planSaving}>
                                    {planSaving ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : null}
                                    Simpan
                                </Button>
                            </div>
                        </form>
                    </CardContent>
                </Card>
            )}

            {/* Tenant yang sudah ada bisa dikelola di sini. */}
            {editingUser && (
                <Card className="border-2 border-primary/20">
                    <CardHeader>
                        <CardTitle>Edit User</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                                <div className="space-y-2">
                                    <Label>Name</Label>
                                    <Input
                                        value={formData.name}
                                        onChange={e => setFormData({ ...formData, name: e.target.value })}
                                        required
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label>Email</Label>
                                    <Input
                                        type="email"
                                        value={formData.email}
                                        onChange={e => setFormData({ ...formData, email: e.target.value })}
                                        required
                                    />
                                </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                                <div className="space-y-2">
                                    <Label>New Password (leave blank to keep)</Label>
                                    <Input
                                        type="password"
                                        value={formData.password}
                                        onChange={e => setFormData({ ...formData, password: e.target.value })}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label>Role</Label>
                                    <Select
                                        value={formData.role}
                                        onValueChange={(v: string) => setFormData({ ...formData, role: v })}
                                    >
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="SUPERADMIN">Super Admin</SelectItem>
                                            <SelectItem value="USER">User</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                            <div className="flex justify-end gap-2">
                                <Button type="button" variant="ghost" onClick={() => setEditingUser(null)}>Cancel</Button>
                                <Button type="submit">Update</Button>
                            </div>
                        </form>
                    </CardContent>
                </Card>
            )}

            {/* Users Table */}
            <div className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
                {users.map(user => (
                    <Card key={user.id} className="overflow-hidden">
                        <CardContent className="p-0">
                            <div className="p-6">
                                <div className="flex justify-between items-start mb-4">
                                    <div className="flex items-center gap-3">
                                        <div className="h-10 w-10 rounded-full bg-slate-100 flex items-center justify-center font-bold text-slate-500">
                                            {user.name?.charAt(0) || user.email.charAt(0)}
                                        </div>
                                        <div>
                                            <h3 className="font-semibold">{user.name || "User"}</h3>
                                            <p className="text-xs text-muted-foreground">{user.email}</p>
                                        </div>
                                    </div>
                                    <div className="flex flex-col items-end gap-1.5">
                                        <Badge variant="outline" className="flex items-center gap-1">
                                            {getRoleIcon(user.role)}
                                            {user.role}
                                        </Badge>
                                        <Badge
                                            variant="outline"
                                            className={user.status === "ACTIVE"
                                                ? "border-[var(--pp-line)] bg-[var(--pp-mint)] text-[var(--pp-ink)]"
                                                : "border-amber-200 bg-amber-50 text-amber-700"}
                                        >
                                            {user.status}
                                        </Badge>
                                    </div>
                                </div>

                                <div className="flex justify-between items-center text-sm text-muted-foreground">
                                    <span>{user._count?.sessions || 0} Sessions</span>
                                    <span>Joined {new Date(user.createdAt).toLocaleDateString()}</span>
                                </div>
                                {user.role === "USER" && user.subscription?.plan ? (
                                    <p className="mt-2 text-sm text-muted-foreground">
                                        Paket: <span className="font-semibold text-foreground">{user.subscription.plan.name}</span>
                                        {formatDateLabel(user.subscription.endsAt) ? (
                                            <> · berlaku s/d <span className="font-medium text-foreground">{formatDateLabel(user.subscription.endsAt)}</span></>
                                        ) : null}
                                    </p>
                                ) : null}
                                {user.role === "USER" ? (
                                    user.whatsappNumber ? (
                                        (() => {
                                            const wa = whatsappHref(user.whatsappNumber, `Halo ${user.name ?? user.email}, saya admin PesanPro.`);
                                            return (
                                                <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                                                    <span className="text-muted-foreground">WhatsApp:</span>
                                                    <span className="font-medium tabular-nums">{formatWhatsappDisplay(user.whatsappNumber)}</span>
                                                    {wa ? (
                                                        <a
                                                            href={wa}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="inline-flex items-center gap-1 font-semibold text-[var(--pp-ink)] underline underline-offset-4"
                                                        >
                                                            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                                            Chat
                                                        </a>
                                                    ) : null}
                                                </p>
                                            );
                                        })()
                                    ) : (
                                        <p className="mt-2 text-xs text-muted-foreground">Belum ada nomor WhatsApp tersimpan.</p>
                                    )
                                ) : null}
                            </div>
                            <div className="bg-slate-50 p-3 flex flex-wrap justify-end gap-2 border-t">
                                {user.role === "USER" && (
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        className={user.status === "ACTIVE"
                                            ? "text-amber-700 hover:text-amber-800"
                                            : "text-[var(--pp-ink)] hover:text-[var(--pp-ink)]"}
                                        onClick={() => setStatusUser(user)}
                                    >
                                        {user.status === "ACTIVE" ? (
                                            <><Ban className="h-4 w-4 mr-1" /> Suspend</>
                                        ) : (
                                            <><RotateCcw className="h-4 w-4 mr-1" /> Reactivate</>
                                        )}
                                    </Button>
                                )}
                                <Button size="sm" variant="ghost" onClick={() => {
                                    setPlanUser(user);
                                    setPlanForm({
                                        planId: user.subscription?.plan?.id ?? "",
                                        duration: "1m",
                                        customDate: "",
                                        reason: "",
                                    });
                                }}>
                                    <CalendarClock className="h-4 w-4 mr-1" /> Atur paket
                                </Button>
                                <Button size="sm" variant="ghost" onClick={() => {
                                    setEditingUser(user);
                                    setFormData({
                                        name: user.name || "",
                                        email: user.email,
                                        password: "",
                                        role: user.role
                                    });
                                }}>
                                    <Edit className="h-4 w-4 mr-1" /> Edit
                                </Button>
                                <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => handleDelete(user.id)}>
                                    <Trash2 className="h-4 w-4 mr-1" /> Delete
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                ))}
            </div>
            {/* Suspend / Reactivate Confirmation */}
            <AlertDialog open={!!statusUser} onOpenChange={(open) => !open && !statusChanging && setStatusUser(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {statusUser?.status === "ACTIVE" ? "Suspend this user?" : "Reactivate this user?"}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {statusUser?.status === "ACTIVE"
                                ? "The user's current dashboard session will be invalidated and their WhatsApp sessions will be stopped. Their account data and subscription will be preserved."
                                : "The user will be allowed to sign in again. Their existing account data and subscription remain unchanged."}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={statusChanging}>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            disabled={statusChanging}
                            onClick={confirmStatusChange}
                            className={statusUser?.status === "ACTIVE"
                                ? "bg-amber-600 hover:bg-amber-700"
                                : "bg-[var(--pp-ink)] hover:bg-[var(--pp-ink)]"}
                        >
                            {statusChanging
                                ? "Updating..."
                                : statusUser?.status === "ACTIVE" ? "Suspend User" : "Reactivate User"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Delete Confirmation */}
            <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This action cannot be undone. This will permanently delete the user request and remove their data from our servers.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={confirmDelete} className="bg-red-600 hover:bg-red-700">Continue</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

function getApiErrorMessage(payload: unknown, fallback: string): string {
    if (!payload || typeof payload !== "object") return fallback;
    const body = payload as { error?: unknown; message?: unknown };
    if (typeof body.error === "string") return body.error;
    if (typeof body.message === "string") return body.message;
    return fallback;
}

function UsersIcon(props: React.SVGProps<SVGSVGElement>) {
    return (
        <svg
            {...props}
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
    )
}
