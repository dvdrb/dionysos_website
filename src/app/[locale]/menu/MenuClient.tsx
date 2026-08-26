"use client";

import Script from "next/script";
import { useLocale, useTranslations } from "next-intl";
import {
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

// Map Supabase public storage URLs to a local-first route (/images/<bucket>/<path>)
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
let SUPABASE_HOST: string | null = null;
try {
  if (SUPABASE_URL) SUPABASE_HOST = new URL(SUPABASE_URL).hostname;
} catch {}
function optimizeUrl(url: string) {
  try {
    const u = new URL(url);
    if (!SUPABASE_HOST || u.hostname !== SUPABASE_HOST) return url;
    const objPrefix = "/storage/v1/object/public/";
    if (!u.pathname.startsWith(objPrefix)) return url;
    const pathRest = u.pathname.slice(objPrefix.length); // `${bucket}/...`
    return `/images/${pathRest}`;
  } catch {
    return url;
  }
}

// --- TIPURI ---
// Aceste tipuri trebuie să corespundă cu datele pe care le vom primi
export type MenuImageType = {
  id: number;
  image_url: string;
  alt_text: string | null;
  width?: number;
  height?: number;
};

export type SectionType = {
  id: string; // Acesta va fi numele categoriei, ex: 'pizza'
  name: string;
  items: MenuImageType[];
};

type NavCategory = { id: string; name: string };

// --- COMPONENTE ---

// CategoryNav (componenta pentru navigarea prin categorii)
type CategoryNavProps = {
  categories: NavCategory[];
  activeCategory: string;
  onCategoryClick: (categoryId: string) => void;
  headerOffset: number;
  navRef: RefObject<HTMLDivElement | null>;
};
const CategoryNav = ({
  categories,
  activeCategory,
  onCategoryClick,
  headerOffset,
  navRef,
}: CategoryNavProps) => (
  <div
    className="bg-black/80 backdrop-blur-sm sticky z-30 py-3"
    style={{ top: headerOffset }}
    ref={navRef}
  >
    <div className="container mx-auto px-4">
      <nav className="flex items-center gap-4 overflow-x-auto pb-2">
        {categories.map((category) => (
          <button
            key={category.id}
            type="button"
            onClick={() => onCategoryClick(category.id)}
            className={`px-6 py-2 text-sm font-semibold rounded-full transition-colors duration-300 flex-shrink-0
              ${
                activeCategory === category.id
                  ? "bg-white text-gray-900 shadow-lg"
                  : "bg-white/80 text-gray-900 hover:bg-white"
              }`}
          >
            {category.name}
          </button>
        ))}
      </nav>
    </div>
  </div>
);

// MenuSection (componenta pentru afișarea imaginilor dintr-o categorie)
type MenuSectionProps = {
  id: string;
  items: MenuImageType[];
  isLoaded: boolean;
  isPrioritySection: boolean;
  scrollMarginTop: number;
};
const MenuSection = ({
  id,
  items,
  isLoaded,
  isPrioritySection,
  scrollMarginTop,
}: MenuSectionProps) => {
  return (
    <section id={id} style={{ scrollMarginTop }}>
      <div className="container mx-auto px-2 sm:px-4">
        <div className="flex flex-col items-center gap-0">
          {items.map((item, itemIndex) => {
            const width = item.width ?? 1400;
            const height = item.height ?? 1849;
            const isPriority = isPrioritySection && itemIndex === 0;
            const src = optimizeUrl(item.image_url);
            return (
              <div
                key={item.id}
                className={`relative w-full max-w-3xl ${
                  isLoaded ? "" : "bg-white/5"
                }`}
                style={{ aspectRatio: `${width} / ${height}` }}
              >
                {isLoaded && (
                  <img
                    src={src}
                    alt={item.alt_text ?? ""}
                    width={width}
                    height={height}
                    loading={isPriority ? "eager" : "lazy"}
                    fetchPriority={isPriority ? "high" : undefined}
                    decoding="async"
                    className="absolute inset-0 h-full w-full select-none object-contain"
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

// --- COMPONENTA PRINCIPALĂ CLIENT ---
export default function MenuClient({ sections }: { sections: SectionType[] }) {
  const locale = useLocale();
  const t = useTranslations();
  const translateCategory = (id: string, fallback: string) => {
    try {
      const v = t(`menu_categories.${id}` as any);
      return v || fallback;
    } catch {
      return fallback;
    }
  };
  const navCategories: NavCategory[] = sections.map(({ id, name }) => ({
    id,
    name: translateCategory(id, name),
  }));
  const [activeCategory, setActiveCategory] = useState("");
  const [headerOffset, setHeaderOffset] = useState(0);
  const [navHeight, setNavHeight] = useState(0);
  const [isCategoryReady, setIsCategoryReady] = useState(false);
  const [loadedSections, setLoadedSections] = useState<Set<string>>(
    () => new Set(),
  );
  const navRef = useRef<HTMLDivElement>(null);
  const initialCategoryRef = useRef<string | null>(null);
  const pendingNavigationTargetRef = useRef<string | null>(null);

  // Compute header height to stick nav right under it
  useEffect(() => {
    if (typeof window === "undefined") return;
    const header = document.querySelector("header");
    const update = () => {
      const h = header instanceof HTMLElement ? header.offsetHeight : 0;
      setHeaderOffset(h);
    };
    update();
    // Observe header size changes
    let ro: ResizeObserver | null = null;
    if (header instanceof HTMLElement && "ResizeObserver" in window) {
      ro = new ResizeObserver(update);
      ro.observe(header);
    }
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("resize", update);
      if (ro && header instanceof HTMLElement) ro.disconnect();
    };
  }, []);

  useEffect(() => {
    const nav = navRef.current;
    const update = () => setNavHeight(nav?.offsetHeight ?? 0);
    update();
    let ro: ResizeObserver | null = null;
    if (nav && "ResizeObserver" in window) {
      ro = new ResizeObserver(update);
      ro.observe(nav);
    }
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("resize", update);
      ro?.disconnect();
    };
  }, []);

  const scrollToCategory = useCallback(
    (categoryId: string, behavior: ScrollBehavior) => {
      const section = document.getElementById(categoryId);
      if (!section) return;

      const header = document.querySelector("header");
      const headerHeight =
        header instanceof HTMLElement ? header.offsetHeight : 0;
      const top =
        section.getBoundingClientRect().top +
        window.scrollY -
        headerHeight -
        (navRef.current?.offsetHeight ?? 0) -
        8;
      window.scrollTo({ top: Math.max(0, top), behavior });
    },
    [],
  );

  // Hash fragments are unavailable during server rendering. Wait to mount an
  // image category until the client selects the requested category, so a deep
  // link never downloads the default category first.
  useEffect(() => {
    const selectCategoryFromHash = () => {
      const hash = window.location.hash.slice(1);
      const hasValidHash = sections.some((section) => section.id === hash);
      const categoryId = hasValidHash ? hash : (sections[0]?.id ?? "");

      setActiveCategory(categoryId);
      setIsCategoryReady(true);
      setLoadedSections((previous) => {
        if (previous.has(categoryId)) return previous;
        const next = new Set(previous);
        next.add(categoryId);
        return next;
      });
      if (initialCategoryRef.current === null) {
        initialCategoryRef.current = categoryId;
      }
      if (hasValidHash) scrollToCategory(categoryId, "auto");
    };

    selectCategoryFromHash();
    window.addEventListener("hashchange", selectCategoryFromHash);
    return () =>
      window.removeEventListener("hashchange", selectCategoryFromHash);
  }, [sections, scrollToCategory]);

  useEffect(() => {
    if (!isCategoryReady) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const pendingTarget = pendingNavigationTargetRef.current;
        const sectionIds = entries
          .filter(
            (entry) =>
              entry.isIntersecting &&
              (!pendingTarget || entry.target.id === pendingTarget),
          )
          .map((entry) => entry.target.id);
        if (sectionIds.length === 0) return;

        if (pendingTarget && sectionIds.includes(pendingTarget)) {
          pendingNavigationTargetRef.current = null;
        }

        setLoadedSections((previous) => {
          let changed = false;
          const next = new Set(previous);
          for (const sectionId of sectionIds) {
            if (!next.has(sectionId)) {
              next.add(sectionId);
              changed = true;
            }
          }
          return changed ? next : previous;
        });
      },
      {
        rootMargin: `-${headerOffset + navHeight + 8}px 0px 200px 0px`,
      },
    );

    sections.forEach((section) => {
      const element = document.getElementById(section.id);
      if (element) observer.observe(element);
    });

    return () => observer.disconnect();
  }, [sections, isCategoryReady, headerOffset, navHeight]);

  useEffect(() => {
    if (!isCategoryReady) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActiveCategory(visible[0].target.id);
      },
      {
        rootMargin: `-${headerOffset + navHeight + 8}px 0px -70% 0px`,
      },
    );

    sections.forEach((section) => {
      const element = document.getElementById(section.id);
      if (element) observer.observe(element);
    });

    return () => observer.disconnect();
  }, [sections, isCategoryReady, headerOffset, navHeight]);

  const handleCategoryClick = (categoryId: string) => {
    if (!sections.some((section) => section.id === categoryId)) return;

    setActiveCategory(categoryId);
    setIsCategoryReady(true);
    setLoadedSections((previous) => {
      if (previous.has(categoryId)) return previous;
      const next = new Set(previous);
      next.add(categoryId);
      return next;
    });
    pendingNavigationTargetRef.current =
      categoryId === activeCategory ? null : categoryId;
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${window.location.search}#${categoryId}`,
    );
    scrollToCategory(categoryId, "smooth");
  };

  if (!sections || sections.length === 0) {
    return (
      <div className="bg-[#1a1a1a] min-h-screen font-sans text-white flex items-center justify-center">
        <p>Meniul este în curs de actualizare. Vă rugăm reveniți mai târziu.</p>
      </div>
    );
  }

  const isBrowser = typeof window !== "undefined";
  const origin = isBrowser
    ? window.location.origin
    : process.env.NEXT_PUBLIC_SITE_URL || "";
  const menuUrl = isBrowser
    ? `${origin}${window.location.pathname}`
    : `${origin}/${locale}/menu`;
  const ld = JSON.stringify([
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Home",
          item: `${origin}/${locale}`,
        },
        { "@type": "ListItem", position: 2, name: "Menu", item: menuUrl },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "Menu",
      name: "Dionysos Menu",
      hasMenuSection: sections.map((s) => ({
        "@type": "MenuSection",
        name: translateCategory(s.id, s.name),
        url: `${menuUrl}#${s.id}`,
      })),
    },
  ]);

  return (
    <div className="bg-[#1a1a1a] min-h-screen font-sans">
      {/* JSON-LD: Breadcrumbs + Menu schema */}
      <Script id="ld-menu" type="application/ld+json">
        {ld}
      </Script>
      <CategoryNav
        categories={navCategories}
        activeCategory={activeCategory}
        onCategoryClick={handleCategoryClick}
        headerOffset={headerOffset}
        navRef={navRef}
      />

      <main>
        {sections.map((section) => (
          <MenuSection
            key={section.id}
            id={section.id}
            items={section.items}
            isLoaded={loadedSections.has(section.id)}
            isPrioritySection={section.id === initialCategoryRef.current}
            scrollMarginTop={headerOffset + navHeight + 8}
          />
        ))}
      </main>
    </div>
  );
}
