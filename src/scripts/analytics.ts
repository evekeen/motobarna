import { SITE } from "@/data/site";

type MixpanelClient = typeof import("mixpanel-browser").default;

let initialized = false;
let loading: Promise<MixpanelClient | null> | null = null;
let client: MixpanelClient | null = null;

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

if (typeof window !== "undefined" && !prefersReducedMotion()) {
  document.documentElement.classList.add("motion-ready");
}

async function initMixpanel() {
  if (initialized) return client;
  if (loading) return loading;
  if (typeof window === "undefined") return null;

  loading = import("mixpanel-browser")
    .then((module) => {
      const mixpanel = module.default;
      mixpanel.init(SITE.mixpanelToken, {
        autocapture: true,
        record_sessions_percent: 100,
        api_host: SITE.mixpanelApiHost,
      });
      initialized = true;
      client = mixpanel;
      return mixpanel;
    })
    .catch((error) => {
      console.warn("Mixpanel initialization failed", error);
      return null;
    });

  return loading;
}

async function track(eventName: string, properties: Record<string, unknown> = {}) {
  const mixpanel = await initMixpanel();

  if (!mixpanel) return;

  try {
    mixpanel.track(eventName, {
      page_path: window.location.pathname,
      ...properties,
    });
  } catch (error) {
    console.warn("Mixpanel tracking failed", error);
  }
}

function configureTelegramTargets() {
  const ctas = document.querySelectorAll<HTMLAnchorElement>("[data-telegram-cta]");
  const opensNewTab = window.matchMedia("(min-width: 760px)").matches;

  ctas.forEach((cta) => {
    if (opensNewTab) {
      cta.target = "_blank";
      cta.rel = "noopener noreferrer";
    } else {
      cta.removeAttribute("target");
      cta.removeAttribute("rel");
    }
  });
}

function observeReveals() {
  const reveals = document.querySelectorAll<HTMLElement>("[data-reveal]");
  if (reveals.length === 0) return;

  if (!("IntersectionObserver" in window) || prefersReducedMotion()) {
    reveals.forEach((reveal) => reveal.classList.add("is-revealed"));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;

        entry.target.classList.add("is-revealed");
        observer.unobserve(entry.target);
      });
    },
    {
      rootMargin: "0px 0px -10% 0px",
      threshold: 0.16,
    },
  );

  reveals.forEach((reveal) => observer.observe(reveal));
}

function bindTelegramCtas() {
  const ctas = document.querySelectorAll<HTMLAnchorElement>("[data-telegram-cta]");

  ctas.forEach((cta) => {
    cta.addEventListener("click", () => {
      const placement = cta.dataset.telegramCta ?? "unknown";
      track("telegram_cta_click", { placement });

      if (placement === "hero") {
        track("hero_cta_click");
      }

      if (placement === "sticky") {
        track("sticky_cta_click");
      }
    });
  });
}

function observeActiveNav() {
  const links = document.querySelectorAll<HTMLAnchorElement>("[data-section-link]");
  if (links.length === 0 || !("IntersectionObserver" in window)) return;

  const sections = Array.from(links)
    .map((link) => link.dataset.sectionLink)
    .filter((id): id is string => Boolean(id))
    .filter((id, index, ids) => ids.indexOf(id) === index)
    .map((id) => document.getElementById(id))
    .filter((section): section is HTMLElement => Boolean(section));

  const setActive = (id: string) => {
    links.forEach((link) => {
      const isActive = link.dataset.sectionLink === id;
      link.classList.toggle("is-active", isActive);

      if (isActive) {
        link.setAttribute("aria-current", "location");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  };

  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];

      if (visible?.target.id) {
        setActive(visible.target.id);
      }
    },
    {
      rootMargin: "-30% 0px -52% 0px",
      threshold: [0.08, 0.2, 0.45],
    },
  );

  sections.forEach((section) => observer.observe(section));
}

function observeSections() {
  const sections = document.querySelectorAll<HTMLElement>("[data-track-section]");
  if (!("IntersectionObserver" in window) || sections.length === 0) return;

  const seen = new Set<string>();
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;

        const name = (entry.target as HTMLElement).dataset.trackSection;
        if (!name || seen.has(name)) return;

        seen.add(name);
        track("section_view", { section: name });
        observer.unobserve(entry.target);
      });
    },
    { threshold: 0.35 },
  );

  sections.forEach((section) => observer.observe(section));
}

function configureStickyCta() {
  const sticky = document.querySelector<HTMLElement>(".sticky-telegram");
  const hero = document.querySelector<HTMLElement>(".hero");
  if (!sticky || !hero || !("IntersectionObserver" in window)) return;

  const observer = new IntersectionObserver(
    ([entry]) => {
      sticky.classList.toggle("is-visible", !entry.isIntersecting);
    },
    { threshold: 0.08 },
  );

  observer.observe(hero);
}

function bindVideoCards() {
  const triggers = document.querySelectorAll<HTMLButtonElement>("[data-video-trigger]");

  triggers.forEach((trigger) => {
    trigger.addEventListener(
      "click",
      () => {
        const src = trigger.dataset.videoSrc;
        const title = trigger.dataset.videoTitle ?? "MotoBarna video";
        const card = trigger.closest<HTMLElement>("[data-video-card]");
        if (!src || !card) return;

        const iframe = document.createElement("iframe");
        iframe.src = `${src}${src.includes("?") ? "&" : "?"}autoplay=1`;
        iframe.title = title;
        iframe.loading = "lazy";
        iframe.allow =
          "accelerometer; autoplay; clipboard-write; compute-pressure; encrypted-media; gyroscope; picture-in-picture; web-share";
        iframe.allowFullscreen = true;

        card.classList.add("is-playing");
        trigger.replaceWith(iframe);
        void track("video_play_click", { title });
      },
      { once: true },
    );
  });
}

window.addEventListener("DOMContentLoaded", () => {
  window.requestAnimationFrame(() => {
    document.body.classList.add("is-loaded");
  });

  configureTelegramTargets();
  bindTelegramCtas();
  bindVideoCards();
  configureStickyCta();
  observeReveals();
  observeActiveNav();
  observeSections();

  window.setTimeout(() => {
    void initMixpanel();
  }, 1200);
});
