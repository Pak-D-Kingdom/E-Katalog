
"use client";

import { FormEvent, useEffect, useState, type ChangeEvent } from "react";
import {
  Check,
  MessageCircle,
  Save,
  Building2,
  Phone,
  MapPin,
  FileText,
  Info,
  Mail,
  Settings,
  RotateCcw,
  ImagePlus,
  Trash2,
} from "lucide-react";
import { api } from "@/lib/types";
import Swal from "sweetalert2";
import HomeSliderSettings from "@/components/admin/dashboard/HomeSliderSettings";

type Settings = {
  nama_instansi: string;
  logo_url: string | null;
  nomor_whatsapp: string;
  alamat: string | null;
  email: string | null;
  hak_cipta: string;
  template_pesan: string;
};

type SettingsSection = "instansi" | "template";

const initial: Settings = {
  nama_instansi: "",
  logo_url: null,
  nomor_whatsapp: "",
  alamat: "",
  email: "procurement@dapurkita.co.id",
  hak_cipta: "© 2026 PT DapurKita Solusi Kuliner Internasional. Hak Cipta Dilindungi Undang-Undang.",
  template_pesan: `Halo {nama_instansi}, saya {nama_pemesan} dari {nama_sekolah} ingin meminta penawaran:

Nomor telepon: {telepon_pemesan}

Rangkuman pilihan:
{daftar_pesanan}

Total estimasi: {total_harga}
Catatan: {catatan}
Kode permintaan: {kode_pesanan}`,
};

const variables = [
  "{nama_instansi}",
  "{nama_pemesan}",
  "{nama_sekolah}",
  "{telepon_pemesan}",
  "{daftar_pesanan}",
  "{total_harga}",
  "{catatan}",
  "{kode_pesanan}",
];

export default function SettingsPage() {
  const [form, setForm] = useState<Settings>(initial);
  const [savedForm, setSavedForm] = useState<Settings | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [settingsReady, setSettingsReady] = useState(false);
  const [savingSection, setSavingSection] = useState<SettingsSection | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  useEffect(() => {
    api<{ pengaturan: Settings | null }>("/api/pengaturan")
      .then(({ pengaturan }) => {
        if (pengaturan) {
          setForm(pengaturan);
          setSavedForm(pengaturan);
        }
        setSettingsReady(true);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  async function submit(e: FormEvent, section: SettingsSection) {
    e.preventDefault();

    const confirmation = await Swal.fire({
      title: section === "instansi"
        ? "Simpan informasi instansi?"
        : "Simpan template WhatsApp?",
      text: section === "instansi"
        ? "Logo, informasi instansi, email, dan teks hak cipta footer akan diperbarui."
        : "Template yang digunakan untuk pesan WhatsApp akan diperbarui.",
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "var(--palette-admin-primary)",
      cancelButtonColor: "var(--palette-admin-text-muted)",
      confirmButtonText: section === "instansi" ? "Ya, simpan informasi" : "Ya, simpan template",
      cancelButtonText: "Batal",
      reverseButtons: true,
    });

    if (!confirmation.isConfirmed) return;

    setError("");
    setMessage("");
    setSavingSection(section);

    try {
      const payload: Settings = {
        ...(savedForm ?? initial),
        ...(section === "instansi"
          ? {
              nama_instansi: form.nama_instansi,
              logo_url: form.logo_url,
              nomor_whatsapp: form.nomor_whatsapp,
              alamat: form.alamat,
              email: form.email,
              hak_cipta: form.hak_cipta,
            }
          : { template_pesan: form.template_pesan }),
      };
      const result = await api<{ pengaturan: Settings }>(
        "/api/pengaturan",
        {
          method: "PUT",
          body: JSON.stringify(payload),
        }
      );

      setSavedForm(result.pengaturan);
      if (section === "instansi") {
        window.dispatchEvent(new CustomEvent("instance-settings-updated", {
          detail: {
            nama_instansi: result.pengaturan.nama_instansi,
            logo_url: result.pengaturan.logo_url,
          },
        }));
      }
      setForm((current) => section === "instansi"
        ? {
            ...current,
            nama_instansi: result.pengaturan.nama_instansi,
            logo_url: result.pengaturan.logo_url,
            nomor_whatsapp: result.pengaturan.nomor_whatsapp,
            alamat: result.pengaturan.alamat,
            email: result.pengaturan.email,
            hak_cipta: result.pengaturan.hak_cipta,
          }
        : { ...current, template_pesan: result.pengaturan.template_pesan });
      const successMessage = section === "instansi"
        ? "Informasi instansi berhasil disimpan."
        : "Template pesan WhatsApp berhasil disimpan.";
      setMessage(successMessage);
      await Swal.fire({
        title: "Berhasil disimpan",
        text: successMessage,
        icon: "success",
        confirmButtonColor: "var(--palette-admin-primary)",
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSavingSection(null);
    }
  }

  async function uploadLogo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setError("");
    setMessage("");
    setUploadingLogo(true);

    try {
      const formData = new FormData();
      formData.append("file", file);
      const result = await api<{ foto_url: string }>("/api/upload", {
        method: "POST",
        body: formData,
      });
      setForm((current) => ({ ...current, logo_url: result.foto_url }));
      setMessage("Logo berhasil diunggah. Simpan informasi instansi untuk menerapkan perubahan.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengunggah logo.");
    } finally {
      setUploadingLogo(false);
    }
  }

  function removeLogo() {
    setForm((current) => ({ ...current, logo_url: null }));
    setMessage("Logo dihapus dari formulir. Simpan informasi instansi untuk menerapkan perubahan.");
    setError("");
  }

  function resetTemplate() {
    setForm((current) => ({ ...current, template_pesan: initial.template_pesan }));
    setMessage("");
    setError("");
  }

  return (
    <div className="min-h-screen space-y-6 bg-admin-neutral p-4 sm:p-6 lg:p-7">

      {/* HEADER */}
      <section className="rounded-xl border border-admin-border bg-admin-surface p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-admin-tertiary-soft text-admin-tertiary">
            <Settings size={23} />
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-admin-text sm:text-2xl">
                Pengaturan Katalog
              </h1>

              <span className="rounded-full bg-admin-primary-soft px-3 py-1 text-[10px] font-bold text-admin-primary">
                KONFIGURASI
              </span>
            </div>

            <p className="mt-1 text-sm text-admin-text-muted">
              Kelola slider beranda, informasi instansi, dan format pesan
              WhatsApp untuk kebutuhan pemesanan katalog B2B.
            </p>
          </div>
        </div>
      </section>

      <div className="space-y-5">
        <HomeSliderSettings />

        {/* INFORMASI INSTANSI */}
        <form onSubmit={(e) => submit(e, "instansi")}>
        <section className="rounded-xl border border-admin-border bg-admin-surface p-5 sm:p-6">
          <div className="mb-6 flex items-center gap-3 border-b border-admin-border-soft pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-admin-primary-soft text-admin-text">
              <Building2 size={20} />
            </div>

            <div>
              <h2 className="text-base font-bold text-admin-text">
                Informasi Instansi
              </h2>
              <p className="text-xs text-admin-text-muted">
                Informasi utama yang ditampilkan pada katalog.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">

            <div className="md:col-span-2">
              <label className="mb-2 block text-sm font-semibold text-admin-text">
                Logo Instansi
              </label>
              <div className="flex flex-col gap-4 rounded-lg border border-admin-border bg-admin-neutral-muted p-4 sm:flex-row sm:items-center">
                <div className="flex h-24 w-40 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-admin-border bg-admin-surface p-3">
                  {form.logo_url ? (
                    <img
                      src={form.logo_url}
                      alt="Pratinjau logo instansi"
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <span className="text-xs text-admin-text-muted">Belum ada logo</span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <label className="flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border border-admin-border bg-admin-surface px-4 py-2 text-sm font-semibold text-admin-text transition hover:bg-admin-neutral-muted">
                    <ImagePlus size={17} />
                    {uploadingLogo ? "Mengunggah..." : "Pilih Logo"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      className="hidden"
                      disabled={!settingsReady || uploadingLogo || savingSection !== null}
                      onChange={uploadLogo}
                    />
                  </label>
                  {form.logo_url && (
                    <button
                      type="button"
                      onClick={removeLogo}
                      disabled={uploadingLogo || savingSection !== null}
                      className="flex min-h-10 items-center justify-center gap-2 rounded-lg border border-red-200 bg-admin-surface px-4 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Trash2 size={16} />
                      Hapus Logo
                    </button>
                  )}
                </div>
              </div>
              <p className="mt-2 text-[11px] text-admin-text-muted">
                Format JPG, PNG, WebP, atau AVIF, maksimal 5 MB. Simpan informasi instansi untuk menerapkan logo.
              </p>
            </div>

            {/* NAMA INSTANSI */}
            <div>
              <label className="mb-2 block text-sm font-semibold text-admin-text">
                Nama Instansi
              </label>

              <div className="flex items-center rounded-lg border border-admin-border bg-admin-surface px-3 transition focus-within:border-admin-tertiary focus-within:ring-2 focus-within:ring-admin-tertiary/10">
                <Building2 size={17} className="shrink-0 text-admin-text-muted" />

                <input
                  required
                  maxLength={191}
                  value={form.nama_instansi}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      nama_instansi: e.target.value,
                    })
                  }
                  placeholder="Masukkan nama instansi"
                  className="w-full bg-transparent px-3 py-3 text-sm text-admin-text outline-none placeholder:text-admin-text-muted"
                />
              </div>
            </div>

            {/* NOMOR WHATSAPP */}
            <div>
              <label className="mb-2 block text-sm font-semibold text-admin-text">
                Nomor WhatsApp Tujuan
              </label>

              <div className="flex items-center rounded-lg border border-admin-border bg-admin-surface px-3 transition focus-within:border-admin-tertiary focus-within:ring-2 focus-within:ring-admin-tertiary/10">
                <Phone size={17} className="shrink-0 text-admin-text-muted" />

                <input
                  required
                  type="tel"
                  value={form.nomor_whatsapp}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      nomor_whatsapp: e.target.value,
                    })
                  }
                  placeholder="6281234567890"
                  className="w-full bg-transparent px-3 py-3 text-sm text-admin-text outline-none placeholder:text-admin-text-muted"
                />
              </div>

              <p className="mt-2 text-[11px] text-admin-text-muted">
                Gunakan kode negara, misalnya 62 untuk Indonesia.
              </p>
            </div>

            {/* ALAMAT */}
            <div className="md:col-span-2">
              <label className="mb-2 block text-sm font-semibold text-admin-text">
                Alamat Instansi
                <span className="ml-1 font-normal text-admin-text-muted">
                  (Opsional)
                </span>
              </label>

              <div className="flex items-start rounded-lg border border-admin-border bg-admin-surface px-3 transition focus-within:border-admin-tertiary focus-within:ring-2 focus-within:ring-admin-tertiary/10">
                <MapPin size={17} className="mt-3 shrink-0 text-admin-text-muted" />

                <textarea
                  rows={3}
                  value={form.alamat || ""}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      alamat: e.target.value || null,
                    })
                  }
                  placeholder="Masukkan alamat lengkap instansi"
                  className="w-full resize-y bg-transparent px-3 py-3 text-sm text-admin-text outline-none placeholder:text-admin-text-muted"
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-admin-text">
                Email Footer
                <span className="ml-1 font-normal text-admin-text-muted">(Opsional)</span>
              </label>

              <div className="flex items-center rounded-lg border border-admin-border bg-admin-surface px-3 transition focus-within:border-admin-tertiary focus-within:ring-2 focus-within:ring-admin-tertiary/10">
                <Mail size={17} className="shrink-0 text-admin-text-muted" />
                <input
                  type="email"
                  maxLength={191}
                  value={form.email || ""}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      email: e.target.value || null,
                    })
                  }
                  placeholder="email@instansi.id"
                  className="w-full bg-transparent px-3 py-3 text-sm text-admin-text outline-none placeholder:text-admin-text-muted"
                />
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="mb-2 block text-sm font-semibold text-admin-text">
                Teks Hak Cipta Footer
              </label>
              <textarea
                required
                maxLength={500}
                rows={2}
                value={form.hak_cipta}
                onChange={(e) =>
                  setForm({
                    ...form,
                    hak_cipta: e.target.value,
                  })
                }
                placeholder="© 2026 Nama Instansi. Hak Cipta Dilindungi Undang-Undang."
                className="w-full resize-y rounded-lg border border-admin-border bg-admin-surface px-3 py-3 text-sm text-admin-text outline-none transition focus:border-admin-tertiary focus:ring-2 focus:ring-admin-tertiary/10 placeholder:text-admin-text-muted"
              />
            </div>
          </div>

          <div className="mt-6 flex justify-end border-t border-admin-border-soft pt-5">
            <button
              type="submit"
              disabled={!settingsReady || savingSection !== null}
              className="flex min-h-11 items-center justify-center gap-2 rounded-lg bg-admin-primary px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-admin-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Save size={17} />
              {savingSection === "instansi" ? "Menyimpan..." : "Simpan Informasi Instansi"}
            </button>
          </div>
        </section>
        </form>

        {/* TEMPLATE WHATSAPP */}
        <form onSubmit={(e) => submit(e, "template")}>
        <section
          id="template-pesan-whatsapp"
          className="scroll-mt-20 rounded-xl border border-admin-border bg-admin-surface p-5 sm:p-6"
        >
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-admin-border-soft pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-admin-tertiary-soft text-admin-tertiary">
                <MessageCircle size={20} />
              </div>

              <div>
                <h2 className="text-base font-bold text-admin-text">
                  Template Pesan WhatsApp
                </h2>

                <p className="text-xs text-admin-text-muted">
                  Atur format pesan otomatis saat pelanggan melakukan pemesanan.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={resetTemplate}
              className="flex items-center gap-2 rounded-md bg-admin-primary-soft px-3 py-2 text-xs font-semibold text-admin-text transition hover:bg-admin-primary-soft"
            >
              <RotateCcw size={14} />
              Reset Template
            </button>
          </div>

          <label className="mb-2 block text-sm font-semibold text-admin-text">
            Isi Template Pesan
          </label>

          <div className="overflow-hidden rounded-lg border border-admin-border transition focus-within:border-admin-tertiary focus-within:ring-2 focus-within:ring-admin-tertiary/10">
            <div className="flex items-center gap-2 border-b border-admin-border-soft bg-admin-neutral-muted px-4 py-3">
              <FileText size={16} className="text-admin-text-muted" />
              <span className="text-xs font-semibold text-admin-text-muted">
                Format Pesan Otomatis
              </span>
            </div>

            <textarea
              required
              rows={9}
              value={form.template_pesan}
              onChange={(e) =>
                setForm({
                  ...form,
                  template_pesan: e.target.value,
                })
              }
              className="w-full resize-y bg-admin-surface p-4 font-mono text-sm leading-7 text-admin-text outline-none"
            />
          </div>

          {/* VARIABLES */}
          <div className="mt-5 rounded-lg bg-admin-neutral p-4">
            <div className="flex items-center gap-2">
              <Info size={16} className="text-admin-tertiary" />

              <p className="text-sm font-bold text-admin-text">
                Variabel yang Tersedia
              </p>
            </div>

            <p className="mt-1 text-xs text-admin-text-muted">
              Gunakan variabel berikut untuk memasukkan informasi secara
              otomatis ke dalam pesan.
            </p>

            <div className="mt-3 flex flex-wrap gap-2">
              {variables.map((variable) => (
                <code
                  key={variable}
                  className="rounded-md border border-admin-border bg-admin-surface px-3 py-2 text-[11px] font-semibold text-admin-tertiary"
                >
                  {variable}
                </code>
              ))}
            </div>
          </div>

          {settingsReady && !savedForm && (
            <p className="mt-4 text-xs text-admin-text-muted">
              Simpan informasi instansi terlebih dahulu sebelum menyimpan template.
            </p>
          )}

          <div className="mt-6 flex justify-end border-t border-admin-border-soft pt-5">
            <button
              type="submit"
              disabled={!settingsReady || !savedForm || savingSection !== null}
              className="flex min-h-11 items-center justify-center gap-2 rounded-lg bg-admin-primary px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-admin-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Save size={17} />
              {savingSection === "template" ? "Menyimpan..." : "Simpan Template WhatsApp"}
            </button>
          </div>
        </section>
        </form>

        {/* NOTIFIKASI */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            <Info size={18} className="mt-0.5 shrink-0" />
            {error}
          </div>
        )}

        {message && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 p-4 text-sm font-medium text-green-700"
          >
            <Check size={18} />
            {message}
          </div>
        )}

        {/* INFORMASI */}
        <div className="flex items-start gap-3 rounded-xl border border-admin-primary-soft bg-admin-primary-soft p-4">
          <MessageCircle
            size={20}
            className="mt-0.5 shrink-0 text-admin-tertiary"
          />

          <div>
            <p className="text-sm font-bold text-admin-text">
              Format Pesan Dapat Dipersonalisasi
            </p>

            <p className="mt-1 text-xs leading-relaxed text-admin-text-muted">
              Pesan WhatsApp dapat memuat daftar item, total harga, identitas
              pemesan, dan kode pesanan yang tercatat di sistem.
            </p>
          </div>
        </div>

      </div>
    </div>
  );
}
