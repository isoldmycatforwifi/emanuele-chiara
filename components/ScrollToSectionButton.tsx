"use client";

import { ChevronDown } from "@/components/icons";

type ScrollToSectionButtonProps = {
  ariaLabel: string;
  targetId: string;
};

export function ScrollToSectionButton({ ariaLabel, targetId }: ScrollToSectionButtonProps) {
  function scrollToSection() {
    const target = document.getElementById(targetId);
    if (!target) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "start",
    });
  }

  return (
    <button
      aria-label={ariaLabel}
      className="focus-ring mt-8 inline-flex h-11 w-11 items-center justify-center text-[var(--sage-dark)] transition-transform duration-300 hover:translate-y-1 sm:mt-9"
      onClick={scrollToSection}
      type="button"
    >
      <ChevronDown className="h-8 w-8" />
    </button>
  );
}
