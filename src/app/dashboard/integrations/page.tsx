import Link from "next/link";
import { BookOpen, KeyRound, Plug, Webhook } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FormPanel } from "@/components/dashboard/integrations/form-panel";
import { WebhookPanel } from "@/components/dashboard/integrations/webhook-panel";
import { ApiKeyPanel } from "@/components/dashboard/integrations/api-key-panel";

const apiBaseUrl = (process.env.NEXT_PUBLIC_APP_URL || process.env.BASE_URL || "https://wagateway.kingofcoding.my.id").replace(/\/+$/, "");

export const metadata = { title: "Integrasi" };

export default function IntegrationsPage() {
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="pp-page-title">Integrasi</h1>
        <p className="text-sm text-muted-foreground">
          Semua sambungan ke PesanPro ada di sini: form yang masuk, kejadian yang dikirim keluar, dan kunci untuk aplikasi Anda.
        </p>
      </header>

      <Tabs defaultValue="form">
        <TabsList>
          <TabsTrigger value="form"><Plug /> Form &amp; Toko</TabsTrigger>
          <TabsTrigger value="webhook"><Webhook /> Webhook</TabsTrigger>
          <TabsTrigger value="api"><KeyRound /> Kunci API</TabsTrigger>
          <TabsTrigger value="guide"><BookOpen /> Panduan</TabsTrigger>
        </TabsList>

        <TabsContent value="form" className="mt-6">
          <FormPanel />
        </TabsContent>

        <TabsContent value="webhook" className="mt-6">
          <WebhookPanel />
        </TabsContent>

        <TabsContent value="api" className="mt-6">
          <ApiKeyPanel />
        </TabsContent>

        <TabsContent value="guide" className="mt-6">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Kirim pesan dari aplikasi Anda</CardTitle>
                <CardDescription>Semua permintaan memakai kunci API dari tab Kunci API.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div>
                  <p className="font-semibold">Alamat dasar</p>
                  <code className="mt-1 block overflow-x-auto rounded-md bg-muted px-3 py-2 text-xs">{apiBaseUrl}/api/v1</code>
                </div>
                <div>
                  <p className="font-semibold">Autentikasi</p>
                  <code className="mt-1 block overflow-x-auto rounded-md bg-muted px-3 py-2 text-xs">x-api-key: wag_••••</code>
                </div>
                <div>
                  <p className="font-semibold">Mengulang tanpa dobel kirim</p>
                  <code className="mt-1 block overflow-x-auto rounded-md bg-muted px-3 py-2 text-xs">Idempotency-Key: id-operasi-anda</code>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Alamat yang sering dipakai</CardTitle>
                <CardDescription>Mulai dari dua ini, lalu tambah sesuai kebutuhan.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div>
                  <p className="font-semibold">Kirim pesan</p>
                  <code className="mt-1 block overflow-x-auto rounded-md bg-muted px-3 py-2 text-xs">POST /api/v1/messages</code>
                </div>
                <div>
                  <p className="font-semibold">Kirim media</p>
                  <code className="mt-1 block overflow-x-auto rounded-md bg-muted px-3 py-2 text-xs">POST /api/v1/media</code>
                </div>
                <p className="text-muted-foreground">
                  Batas dan izin tiap kunci diatur di tab Kunci API. Pakai izin seperlunya.
                </p>
              </CardContent>
            </Card>

            <Card className="md:col-span-2">
              <CardHeader>
                <CardTitle>Plugin WordPress</CardTitle>
                <CardDescription>Satu plugin untuk tiap sumber form. Isi pesan diatur di WordPress, lalu dikirim lewat antrean PesanPro.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <Button asChild variant="outline"><a href="/api/public/plugin/wordpress" download>Contact Form 7</a></Button>
                  <Button asChild variant="outline"><a href="/api/public/plugin/woocommerce" download>WooCommerce</a></Button>
                  <Button asChild variant="outline"><a href="/api/public/plugin/elementor" download>Elementor Form</a></Button>
                  <Button asChild variant="ghost"><Link href="/docs">Buka dokumentasi</Link></Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Unggah ZIP di WordPress lewat Plugins, Add New, lalu Upload Plugin. Plugin memakai token integrasi, bukan kunci API.
                </p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
