"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import rawSiteConfig from "@/lib/site-config.json";
import { uiStringsFor } from "@/lib/ui-strings";
import type { SiteConfig } from "@/lib/site-config";
import { Brand, Header, Footer } from "@/components/Layout";
import { AccountArea } from "@/components/AccountArea";
import { CheckoutPress } from "@/components/CheckoutPress";

const config = rawSiteConfig as SiteConfig;

function brandMark() {
  const logo: unknown = config.brandLogo;
  const src = typeof logo === "string" ? logo : (logo && typeof logo === "object" && "src" in (logo as object) ? String((logo as { src: unknown }).src) : null);
  if (!src) return undefined;
  return <img src={src} alt="" width={28} height={28} />;
}

export function SiteHeader({ config, language, currentPath }: { config: SiteConfig; language?: string; currentPath?: string }) {
  const pathname = usePathname();
  const path = currentPath ?? pathname ?? "/";
  const ui = uiStringsFor(language ?? config.language ?? "en");
  const navLink = (item: { label: string; href: string }) => {
    const current = path === item.href || (item.href !== "/" && path.startsWith(item.href));
    return (
      <Link key={item.href} href={item.href} className="ss-nav-link" aria-current={current ? "page" : undefined}>
        {item.label}
      </Link>
    );
  };
  const items = config.nav ?? [];
  // The header row keeps its four links; a fifth nav entry surfaces in the
  // header's one second-level menu (group.links) instead of disappearing.
  const links = items.slice(0, 4).map(navLink);
  const groupLinks = items.slice(4).map(navLink);
  return (
    <Header
      className="site-header"
      brand={<Brand name={config.brandName} logo={brandMark()} />}
      links={links}
      group={groupLinks.length ? { label: "More", links: groupLinks } : undefined}
      actions={<AccountArea />}
      menuLabel={ui.siteMenu}
    />
  );
}

export function SiteFooter({ language }: { language: string }) {
  const ui = uiStringsFor(language);
  return (
    <Footer
      className="site-footer"
      smallprint={
        <>
          <p><a href={`mailto:${ui.contactEmail}`}>{ui.contactEmail}</a></p>
          <p><a href="/api/pay/portal" data-shipsite-billing-portal>{ui.billingPortal}</a></p>
          {config.footerNote ? <p>{config.footerNote}</p> : null}
        </>
      }
    >
      {(config.footerGroups ?? []).map((group) => (
        <div key={group.title} className="site-footer-group">
          <h2>{group.title}</h2>
          <ul>
            {group.links.map((link) => (
              <li key={link.href}><Link href={link.href}>{link.label}</Link></li>
            ))}
          </ul>
        </div>
      ))}
    </Footer>
  );
}

/** Header and footer around one page, with the skip link every page carries. */
export default function SiteChrome({ children, language, path }: { children: ReactNode; language: string; path: string }) {
  const ui = uiStringsFor(language);
  return (
    <>
      <CheckoutPress />
      <a className="ss-skip" href="#main">{ui.skipToContent}</a>
      <SiteHeader config={config} language={language} currentPath={path} />
      <main id="main" tabIndex={-1}>{children}</main>
      <SiteFooter language={language} />
    </>
  );
}
