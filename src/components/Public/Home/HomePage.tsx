"use client";

import { useEffect, useState, type TransitionEvent } from "react";
import { ArrowRight, BadgeCheck, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import {
  getProductDescription,
  hargaSatuan,
  rupiah,
} from "@/lib/types";
import type { Product } from "@/lib/types";
import type { HomeSlide } from "@/lib/home-slides";

export type HomeOffer = {
  productId: number;
  category: string;
  sku: string;
  title: string;
  description: string;
  details: string[];
  priceLabel: string;
  price: string;
  priceValue: number;
  unit?: string;
  image: string | null;
  overlayBadges?: boolean;
};

const homeCategoryOrder = ["Bahan Baku", "Perizinan", "Perawatan", "Peralatan"];

export function getHomeOffers(products: Product[]): HomeOffer[] {
  const firstProductByCategory = new Map<number, Product>();

  for (const product of products) {
    const categoryId = product.kategori?.id;
    if (
      categoryId !== undefined &&
      !firstProductByCategory.has(categoryId) &&
      hargaSatuan(product) !== null
    ) {
      firstProductByCategory.set(categoryId, product);
    }
  }

  return [...firstProductByCategory.values()]
    .sort((a, b) => {
      const aOrder = homeCategoryOrder.indexOf(a.kategori?.nama_kategori || "");
      const bOrder = homeCategoryOrder.indexOf(b.kategori?.nama_kategori || "");
      return (aOrder < 0 ? Number.MAX_SAFE_INTEGER : aOrder) -
        (bOrder < 0 ? Number.MAX_SAFE_INTEGER : bOrder);
    })
    .map((product) => {
      const priceValue = hargaSatuan(product) ?? 0;
      const unit = product.satuan.trim() || "unit";
      const description = getProductDescription(product.deskripsi);
      return {
        productId: product.id,
        category: product.kategori?.nama_kategori || "Lainnya",
        sku: product.kode_produk,
        title: product.nama_produk,
        description,
        details: [`Satuan: ${unit}`],
        priceLabel: "Harga Satuan",
        price: rupiah(priceValue),
        priceValue,
        unit,
        image: product.foto_url,
        overlayBadges: true,
      };
    });
}

const homePillars = [
  {
    title: "Bahan Baku",
    categorySlug: "bahan-baku",
    image: "/daging-sapi-australian-striploin.png",
    imageAlt: "Daging sapi Australian striploin",
    badge: "Fresh & Dry",
    description: "Komoditas pangan bermutu tinggi, pasokan tepat dan terverifikasi halal, serta sembako grosir dan sanitasi kimia.",
    action: "Lihat Pasokan Pangan"
  },
  {
    title: "Perizinan",
    categorySlug: "perizinan",
    image: "/haccp-food-safety-audit.png",
    imageAlt: "Audit keamanan pangan HACCP",
    badge: "Audit Standard",
    description: "Pendampingan sertifikasi kelayakan hygiene dan sertifikasi tata ruang dapur industri oleh auditor resmi.",
    action: "Lihat Paket Perizinan"
  },
  {
    title: "Perawatan",
    categorySlug: "perawatan",
    image: "/maintenance-deep-cleaning.png",
    imageAlt: "Layanan perawatan dan deep cleaning",
    badge: "Preventif 24/7",
    description: "Kontrak inspeksi pipa gas bertekanan, servis cold-storage berkala, deep cleaning exhaust, dan penanggulangan hama.",
    action: "Lihat Paket Servis"
  },
  {
    title: "Peralatan",
    categorySlug: "peralatan",
    image: "/commercial-combi-steam-oven.png",
    imageAlt: "Commercial combi steam oven",
    badge: "Garansi 2 Thn",
    description: "Peralatan memasak kapasitas tinggi berbahan stainless steel food grade 304 tahan banting untuk produksi nonstop.",
    action: "Lihat Kitchen Hardware"
  }
];

function HomeHeroSlider({
  instanceName,
  slides: configuredSlides,
}: {
  instanceName: string;
  slides: HomeSlide[];
}) {
  const homeSlides = configuredSlides.map((slide) => slide.foto_url);
  const [slidePosition, setSlidePosition] = useState(1);
  const [transitionEnabled, setTransitionEnabled] = useState(true);
  const slides = [homeSlides[homeSlides.length - 1], ...homeSlides, homeSlides[0]];
  const activeSlide =
    slidePosition === 0
      ? homeSlides.length - 1
      : slidePosition === homeSlides.length + 1
        ? 0
        : slidePosition - 1;

  useEffect(() => {
    if (transitionEnabled) return;
    const frame = window.requestAnimationFrame(() => {
      setTransitionEnabled(true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [transitionEnabled]);

  const showPrevious = () =>
    setSlidePosition((current) => Math.max(0, current - 1));
  const showNext = () =>
    setSlidePosition((current) =>
      Math.min(homeSlides.length + 1, current + 1)
    );
  const handleTransitionEnd = (event: TransitionEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || event.propertyName !== "transform") {
      return;
    }
    if (slidePosition === homeSlides.length + 1) {
      setTransitionEnabled(false);
      setSlidePosition(1);
    } else if (slidePosition === 0) {
      setTransitionEnabled(false);
      setSlidePosition(homeSlides.length);
    }
  };

  return (
    <div
      role="region"
      aria-label={`Sorotan katalog ${instanceName}`}
      aria-roledescription="carousel"
      className="relative mx-auto aspect-[16/7] w-full overflow-hidden bg-[var(--palette-page)]"
    >
      <div
        onTransitionEnd={handleTransitionEnd}
        className={`flex h-full w-full flex-nowrap ${
          transitionEnabled ? "transition-transform duration-700 ease-in-out" : "transition-none"
        }`}
        style={{ transform: `translateX(-${slidePosition * 100}%)` }}
      >
        {slides.map((slide, position) => {
          const index = (position - 1 + homeSlides.length) % homeSlides.length;
          return (
            <article
              key={`${position}-${slide}`}
              role="group"
              aria-roledescription="slide"
              aria-label={`${index + 1} dari ${homeSlides.length}`}
              className="relative h-full min-w-0 basis-full shrink-0"
            >
              <img
                src={slide}
                alt=""
                fetchPriority={position === 1 ? "high" : "auto"}
                className="absolute inset-0 h-full w-full object-cover"
              />
            </article>
          );
        })}
      </div>
      <button
        type="button"
        onClick={showPrevious}
        aria-label="Slide sebelumnya"
        className="absolute left-2 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-slate-950/45 text-white transition hover:bg-slate-950/70 sm:left-5 sm:h-11 sm:w-11"
      >
        <ChevronLeft size={22} />
      </button>
      <button
        type="button"
        onClick={showNext}
        aria-label="Slide berikutnya"
        className="absolute right-2 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-slate-950/45 text-white transition hover:bg-slate-950/70 sm:right-5 sm:h-11 sm:w-11"
      >
        <ChevronRight size={22} />
      </button>
      <div className="absolute bottom-3 right-4 z-10 flex items-center gap-1.5 sm:bottom-5 sm:right-8">
        {homeSlides.map((slide, index) => (
          <button
            key={slide}
            type="button"
            onClick={() => {
              setTransitionEnabled(true);
              setSlidePosition(index + 1);
            }}
            aria-label={`Tampilkan slide ${index + 1}`}
            aria-current={activeSlide === index ? "true" : undefined}
            className={`h-1.5 rounded-full transition-all ${
              activeSlide === index ? "w-6 bg-white" : "w-1.5 bg-white/60 hover:bg-white"
            }`}
          />
        ))}
      </div>
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 120"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-8 w-full sm:h-10 lg:h-12"
      >
        <path
          fill="var(--palette-accent)"
          d="M0 36C155 100 284 106 454 76c177-31 283-63 454-48 200 18 347 75 532 5v100H0Z"
        />
        <path
          fill="var(--palette-page)"
          d="M0 76c165-52 289-37 451-10 174 29 312 30 486-1 178-32 331-66 503-8v80H0Z"
        />
      </svg>
    </div>
  );
}

function HomeSectionWave({ background }: { background: string }) {
  const wavePath = "M0 55C180 18 290 24 455 46c185 24 340 28 515-1 165-27 320-24 470 3v72H0Z";

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1440 120"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-16 w-full sm:h-20"
    >
      <path fill={background} d={wavePath} />
      <path
        d="M0 55C180 18 290 24 455 46c185 24 340 28 515-1 165-27 320-24 470 3"
        fill="none"
        stroke="var(--palette-accent)"
        strokeWidth="2"
      />
    </svg>
  );
}

export default function HomePage({
  slides,
  instanceName
}: {
  slides: HomeSlide[];
  instanceName: string;
}) {
  return <>
    <section id="home" className="relative overflow-hidden bg-[var(--palette-page)]">
      <HomeHeroSlider instanceName={instanceName} slides={slides} />
      <HomeSectionWave background="var(--palette-surface-muted)" />
    </section>

    <section className="relative overflow-hidden bg-[var(--palette-surface-muted)]">
      <svg aria-hidden="true" viewBox="0 0 240 280" className="pointer-events-none absolute -right-4 top-10 z-0 h-48 w-40 opacity-40">
        <path fill="none" stroke="var(--palette-accent)" strokeLinecap="round" strokeWidth="7" d="M230 8c-82 19-88 68-140 111s-35 93 21 145" />
        <path fill="none" stroke="var(--palette-primary)" strokeLinecap="round" strokeWidth="2" d="M213 26c-60 17-70 54-113 91s-26 72 9 111" />
      </svg>
      <svg aria-hidden="true" viewBox="0 0 280 180" className="pointer-events-none absolute -bottom-10 -left-4 z-0 h-36 w-56 opacity-30">
        <path fill="none" stroke="var(--palette-accent)" strokeLinecap="round" strokeWidth="7" d="M-8 113c62-73 138-83 184-34s51 67 112 22" />
        <path fill="none" stroke="var(--palette-primary)" strokeLinecap="round" strokeWidth="2" d="M-5 143c70-64 132-65 174-23s58 42 116 5" />
      </svg>
      <div className="relative z-10 mx-auto max-w-7xl px-5 pb-24 pt-8 lg:px-8 lg:pb-28 lg:pt-10">
        <div className="grid items-center gap-8 lg:grid-cols-[1.2fr_.8fr] lg:gap-12">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--palette-primary-soft)] px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-slate-600"><BadgeCheck size={14} className="text-[var(--palette-primary)]"/> PLATFORM PENGADAAN KOMERSIAL TERPADU</span>
            <h2 className="mt-4 max-w-2xl text-4xl font-black leading-[1.08] tracking-tight text-slate-900 md:text-5xl">Solusi Lengkap untuk Setiap Kebutuhan <span className="text-[var(--palette-primary-dark)]">Dapur Profesional</span></h2>
            <p className="mt-4 max-w-2xl text-lg leading-7 text-slate-600">Mitra pengadaan B2B terpercaya untuk restoran, hotel, catering, dan cloud kitchen di seluruh Indonesia. Dari pasokan bahan baku segar, sertifikasi HACCP berlisensi, instalasi peralatan berat, hingga servis preventif terencana.</p>
          </div>
          <div className="relative overflow-hidden rounded-[2rem_0.75rem_2rem_0.75rem] border border-slate-200 bg-white p-2 shadow-xl">
            <div className="relative flex aspect-[1.35/1] items-center justify-center overflow-hidden rounded-[1.6rem_0.5rem_1.6rem_0.5rem] bg-gradient-to-br from-[var(--palette-green-pale)] via-[var(--palette-sand)] to-[var(--palette-lavender)]">
              <img src="/horeca-standardisasi.png" alt="Standarisasi HORECA Pro" className="absolute inset-0 h-full w-full object-cover"/>
            </div>
          </div>
        </div>
      </div>
      <HomeSectionWave background="var(--palette-page)" />
    </section>

    <section className="relative overflow-hidden bg-[var(--palette-page)] pb-28">
      <div className="relative z-10 mx-auto max-w-7xl px-5 pt-10 lg:px-8 lg:pt-14">
        <div className="mb-7 flex items-end justify-between gap-4">
          <div><p className="text-xs font-bold uppercase tracking-widest text-[var(--palette-primary)]">INFRASTRUKTUR PENGADAAN LENGKAP</p><h2 className="mt-2 text-3xl font-black text-slate-900 md:text-4xl">4 Pilar Utama Solusi Dapur Komersial</h2><p className="mt-2 max-w-2xl text-base leading-6 text-slate-600">Dukungan hulu ke hilir untuk menjamin kepatuhan sanitasi, kelancaran operasional harian, dan keandalan alat pemanas maupun pendingin berdaya tinggi.</p></div>
          <Link href="/katalog" className="hidden items-center gap-1 pb-1 text-sm font-bold text-[var(--palette-primary)] sm:flex">Buka Seluruh Katalog B2B <ArrowRight size={16}/></Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {homePillars.map((item) => {
            return (
              <article key={item.title} className="flex min-h-[290px] flex-col rounded-[2rem_0.75rem_2rem_0.75rem] bg-white p-5 shadow-sm">
                <div className="relative -mx-5 -mt-5 mb-4 aspect-[16/9] overflow-hidden rounded-t-[2rem] bg-gradient-to-br from-[var(--palette-green-pale)] via-[var(--palette-sand)] to-[var(--palette-lavender)]">
                  <img
                    src={item.image}
                    alt={item.imageAlt}
                    loading="lazy"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                </div>
                <h3 className="text-lg font-extrabold text-slate-900">{item.title}</h3>
                <span className="mt-2 w-fit rounded bg-[var(--palette-blue-soft)] px-2.5 py-1.5 text-xs text-slate-600">{item.badge}</span>
                <p className="mt-3 min-h-16 text-sm leading-5 text-slate-600">{item.description}</p>
                <Link href={`/katalog?kategori=${item.categorySlug}`} className="mt-auto flex items-center justify-between rounded-full bg-[var(--palette-primary-soft)] px-4 py-2.5 text-[13px] font-bold text-[var(--palette-primary-dark)] hover:bg-[var(--palette-blue-medium)]">{item.action}<ChevronRight size={15}/></Link>
              </article>
            );
          })}
        </div>
      </div>
    </section>

  </>;
}