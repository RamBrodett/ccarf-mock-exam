"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icons";

const ITEMS: { href: string; label: string; icon: IconName }[] = [
  { href: "/dashboard", label: "Home", icon: "home" },
  { href: "/study", label: "Study", icon: "study" },
  { href: "/exam", label: "Practice exam", icon: "exam" },
  { href: "/progress", label: "Progress", icon: "chart" },
];

function isActive(path: string, href: string) {
  return path === href || path.startsWith(href + "/") || (href === "/dashboard" && path.startsWith("/results"));
}

export function TopNav() {
  const path = usePathname();
  return (
    <nav className="nav" aria-label="Main">
      {ITEMS.map((i) => (
        <Link key={i.href} href={i.href} aria-current={isActive(path, i.href) ? "page" : undefined}>
          <Icon name={i.icon} size={17} />
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

export function TabBar() {
  const path = usePathname();
  return (
    <nav className="tabbar" aria-label="Main">
      {ITEMS.map((i) => (
        <Link key={i.href} href={i.href} aria-current={isActive(path, i.href) ? "page" : undefined}>
          <Icon name={i.icon} size={22} />
          {i.label === "Practice exam" ? "Exam" : i.label}
        </Link>
      ))}
    </nav>
  );
}
