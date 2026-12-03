
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import {
    LayoutDashboard,
    Package,
    Settings,
    Store,
    X,
    Tags,
    ShoppingBag,
    Images,
} from "lucide-react";

const menuItems = [
    {
        title: "Dashboard",
        href: "/admin/dashboard",
        icon: LayoutDashboard,
    },
    {
        title: "Kelola Produk (CRUD)",
        href: "/admin/dashboard/produk",
        icon: Package,
    },
    {
        title: "Kelola Kategori",
        href: "/admin/dashboard/kategori",
        icon: Tags,
    },
    {
        title: "Kelola Pesanan",
        href: "/admin/dashboard/pesanan",
        icon: ShoppingBag,
    },
    {
        title: "Pencari Gambar Produk",
        href: "/admin/dashboard/image-finder",
        icon: Images,
    },
    {
        title: "Pengaturan",
        href: "/admin/dashboard/pengaturan",
        icon: Settings,
    },
];

interface SidebarProps {
    logoUrl: string | null;
    collapsed?: boolean;
    onNavigate?: () => void;
    onCloseMobile?: () => void;
}

export default function Sidebar({
    logoUrl,
    collapsed = false,
    onNavigate,
    onCloseMobile,
}: SidebarProps) {
    const pathname = usePathname();
    const sidebarRef = useRef<HTMLElement>(null);

    useEffect(() => {
        const resetDesktopScroll = () => {
            if (window.matchMedia("(min-width: 1024px)").matches) {
                sidebarRef.current?.scrollTo({ top: 0 });
            }
        };
        resetDesktopScroll();
        window.addEventListener("resize", resetDesktopScroll);
        return () => window.removeEventListener("resize", resetDesktopScroll);
    }, []);

    return (
        <aside ref={sidebarRef} className="flex h-screen w-full flex-col overflow-y-auto border-r border-admin-border bg-admin-neutral lg:overflow-y-hidden">

            {/* Logo */}
            <div className="relative flex h-[110px] items-center justify-center border-b border-admin-border">
                <button
                    type="button"
                    aria-label="Tutup menu navigasi"
                    className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-lg text-admin-text-muted hover:bg-admin-surface lg:hidden"
                    onClick={onCloseMobile}
                >
                    <X size={19} />
                </button>

                {collapsed ? (
                    <img
                        src={logoUrl || "/beli-indonesia-logo.jpeg"}
                        alt="Beli Indonesia"
                        className="hidden h-auto w-[60px] object-contain lg:block"
                    />
                ) : (
                    <div className="text-center">
                        <img
                            src={logoUrl || "/beli-indonesia-logo.jpeg"}
                            alt="Beli Indonesia"
                            className="mx-auto mb-1 h-auto w-[170px] max-w-full object-contain"
                        />
                    </div>
                )}
            </div>

            {/* Navigation */}
            <nav className={`flex-1 px-3 py-6 ${collapsed ? "lg:px-2" : ""}`}>

                {!collapsed && (
                    <p className="mb-3 px-2 text-[9px] font-bold tracking-wider text-admin-text-muted">
                        MANAJEMEN INVENTARIS
                    </p>
                )}

                <div className="space-y-1">
                    {menuItems.map((item) => {
                        const Icon = item.icon;

                        const active =
                            pathname === item.href ||
                            (item.href === "/admin/dashboard/produk" &&
                                pathname === "/admin/dashboard/riwayat-harga") ||
                            (item.href !== "/admin/dashboard" &&
                                pathname.startsWith(item.href));
                        const productLink = item.href === "/admin/dashboard/produk";
                        const itemClass = active
                            ? productLink
                                ? "bg-admin-primary-soft text-black"
                                : "bg-admin-primary text-white"
                            : productLink
                                ? "text-black hover:bg-admin-surface"
                                : "text-admin-primary hover:bg-admin-surface";

                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                title={collapsed ? item.title : undefined}
                                onClick={onNavigate}
                                className={`flex h-9 items-center rounded-md text-[12px] font-semibold transition-colors ${collapsed
                                    ? "lg:justify-center lg:px-0"
                                    : "gap-3 px-3"
                                    } ${itemClass}`}
                            >
                                <Icon size={17} />
                                {!collapsed && <span>{item.title}</span>}
                            </Link>
                        );
                    })}
                </div>

                {!collapsed && (
                    <p className="mb-3 mt-8 px-2 text-[9px] font-bold tracking-wider text-admin-text-muted">
                        CUSTOMER VIEW
                    </p>
                )}

                <Link
                    href="/"
                    title={collapsed ? "Kunjungi Portal Publik" : undefined}
                    onClick={onNavigate}
                    className={`flex h-9 items-center rounded-md text-[12px] font-semibold text-admin-primary transition hover:bg-admin-surface ${collapsed
                        ? "lg:justify-center lg:px-0"
                        : "gap-3 px-3"
                        }`}
                >
                    <Store size={17} />
                    {!collapsed && <span>Kunjungi Portal Publik</span>}
                </Link>

            </nav>
        </aside>
    );
}
