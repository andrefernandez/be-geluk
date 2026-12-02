"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { Menu, X } from "lucide-react";

export function Navigation() {
    const pathname = usePathname();
    const { data: session } = useSession();
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

    if (!session) return null;

    const isAdminOrManager = (session?.user as any)?.role === "ADMIN" || (session?.user as any)?.role === "MANAGER";
    const isInvestor = (session?.user as any)?.role === "INVESTOR";
    const isContador = (session?.user as any)?.role === "CONTADOR";
    const isComercialOrParceiro = (session?.user as any)?.role === "COMERCIAL" || (session?.user as any)?.role === "PARCEIRO";

    const navItems = isInvestor ? [] : isContador ? [
        { name: "Custos", path: "/custos" },
    ] : isComercialOrParceiro ? [
        { name: "Cedentes", path: "/clientes" },
        { name: "Crédito", path: "/credito" },
    ] : [
        { name: "Dashboard", path: "/" },
        { name: "B.o's", path: "/bos" },
        { name: "Operações", path: "/operacoes" },
        { name: "Crédito", path: "/credito" },
        { name: "Re-desconto", path: "/redesconto" },
        { name: "Acordos", path: "/acordos" },
        { name: "Cedentes", path: "/clientes" },
        { name: "Investidores", path: "/investidores" },
        { name: "Custos", path: "/custos" },
        ...(isAdminOrManager ? [
            { name: "Usuários", path: "/usuarios" },
            { name: "Taxas e Tarifas", path: "/taxas-tarifas" }
        ] : []),
    ];

    return (
        <div style={{ display: 'contents' }}>
            {/* Unified Topbar */}
            <div className="mobile-topbar">
                <Link href="/">
                    <img src="/logo.png" alt="Geluk Logo" className="logo-img-mobile" style={{ cursor: "pointer" }} />
                </Link>
                <button onClick={() => setIsMobileMenuOpen(true)} className="menu-btn" aria-label="Abrir menu">
                    <Menu size={24} color="var(--text-primary)" />
                </button>
            </div>

            {/* Drawer Backdrop */}
            {isMobileMenuOpen && (
                <div className="drawer-backdrop" onClick={() => setIsMobileMenuOpen(false)}></div>
            )}

            {/* Sidebar / Drawer */}
            <nav className={`nav-sidebar ${isMobileMenuOpen ? 'open' : ''}`}>
                <div className="nav-logo flex-between" style={{ alignItems: "center" }}>
                    <Link href="/" style={{ display: "flex", alignItems: "center" }}>
                        <img src="/logo.png" alt="Geluk Logo" className="logo-img" style={{ cursor: "pointer" }} />
                    </Link>
                    <button onClick={() => setIsMobileMenuOpen(false)} className="close-btn" aria-label="Fechar menu">
                        <X size={24} color="var(--text-primary)" />
                    </button>
                </div>

                <div className="nav-links">
                    {navItems.map(item => {
                        const isActive = item.path === '/' ? pathname === '/' : pathname.startsWith(item.path);
                        return (
                            <Link 
                                key={item.path} 
                                href={item.path} 
                                onClick={() => setIsMobileMenuOpen(false)} 
                                className={`nav-link ${isActive ? 'active' : ''}`}
                            >
                                <span className="nav-text">{item.name}</span>
                            </Link>
                        );
                    })}
                </div>

                <div className="nav-footer">
                    <div className="user-profile">
                        <div className="avatar">
                            {session.user?.name?.charAt(0) || "U"}
                        </div>
                        <div className="user-info">
                            <p className="user-name">{session.user?.name}</p>
                            <p className="user-role">{session.user?.email}</p>
                        </div>
                    </div>
                    <button onClick={() => signOut()} className="logout-btn">
                        Sair
                    </button>
                </div>
            </nav>            <style jsx>{`
                .nav-sidebar {
                    width: 280px;
                    background: #ffffff;
                    border-right: 1px solid var(--card-border);
                    display: flex;
                    flex-direction: column;
                    padding: 2.5rem 0;
                    position: fixed;
                    top: 0;
                    left: 0;
                    height: 100vh;
                    z-index: 10001;
                    transform: translateX(-100%);
                    transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                }

                .nav-sidebar.open {
                    transform: translateX(0);
                }

                .nav-logo {
                    margin-bottom: 2.5rem;
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    padding: 0 1.5rem;
                }

                .logo-img {
                    width: 110px;
                    height: auto;
                }

                .nav-links {
                    display: flex;
                    flex-direction: column;
                    gap: 0.5rem;
                    flex: 1;
                    padding: 0 1.25rem;
                }

                .nav-link {
                    display: flex;
                    align-items: center;
                    gap: 0.75rem;
                    padding: 0.875rem 1.25rem;
                    border-radius: var(--radius-sm);
                    color: var(--text-secondary);
                    font-size: 0.75rem;
                    font-weight: 700;
                    text-transform: uppercase;
                    letter-spacing: 0.05em;
                    transition: all var(--transition-fast);
                }

                .nav-link:hover {
                    color: var(--text-primary);
                    background: var(--bg-secondary);
                }

                .nav-link.active {
                    color: var(--text-primary) !important;
                    background: var(--bg-tertiary) !important;
                    font-weight: 800;
                }

                .nav-footer {
                    margin-top: 2rem;
                    padding: 2rem 1.5rem 0 1.5rem;
                    border-top: 1px solid var(--card-border);
                    display: flex;
                    flex-direction: column;
                    gap: 1.25rem;
                }

                .user-profile {
                    display: flex;
                    align-items: center;
                    gap: 0.75rem;
                }

                .avatar {
                    width: 32px;
                    height: 32px;
                    border-radius: 50%;
                    background: var(--bg-secondary);
                    border: 1px solid var(--card-border);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-weight: 700;
                    font-size: 0.75rem;
                    color: var(--text-primary);
                }

                .user-name {
                    font-size: 0.8125rem;
                    font-weight: 700;
                    color: var(--text-primary);
                }

                .user-role {
                    font-size: 0.75rem;
                    color: var(--text-tertiary);
                }

                .logout-btn {
                    width: 100%;
                    padding: 0.625rem;
                    border-radius: var(--radius-sm);
                    background: transparent;
                    color: var(--accent-red);
                    font-size: 0.75rem;
                    font-weight: 700;
                    text-transform: uppercase;
                    border: 1px solid rgba(225, 29, 72, 0.2);
                    transition: all var(--transition-fast);
                }

                .logout-btn:hover {
                    background: rgba(225, 29, 72, 0.05);
                    border-color: rgba(225, 29, 72, 0.4);
                }

                .mobile-topbar {
                    position: fixed;
                    top: 0;
                    left: 0;
                    width: 100%;
                    height: 70px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    padding: 0;
                    background: #ffffff;
                    border-bottom: 1px solid var(--card-border);
                    z-index: 9990;
                }

                .logo-img-mobile {
                    width: 120px;
                    height: auto;
                    position: absolute;
                    left: 50%;
                    top: 50%;
                    transform: translate(-50%, -50%);
                }

                .menu-btn {
                    position: absolute;
                    left: 0.75rem;
                    top: 50%;
                    transform: translateY(-50%);
                }

                .menu-btn, .close-btn {
                    background: transparent;
                    border: none;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    padding: 0;
                    width: 44px;
                    height: 44px;
                    border-radius: var(--radius-sm);
                    transition: background var(--transition-fast);
                }

                .menu-btn:hover, .close-btn:hover {
                    background: rgba(0, 0, 0, 0.05);
                }

                .drawer-backdrop {
                    position: fixed;
                    top: 0;
                    left: 0;
                    width: 100%;
                    height: 100vh;
                    background: rgba(0, 0, 0, 0.4);
                    backdrop-filter: blur(2px);
                    z-index: 10000;
                    opacity: 1;
                    animation: fadeIn 0.3s ease-out;
                }
            `}</style>
        </div>
    );
}
