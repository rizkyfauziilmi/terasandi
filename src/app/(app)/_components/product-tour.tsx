"use client";

import { driver, type DriveStep } from "driver.js";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { completeTour } from "@/app/(app)/actions";
import { tourStepsFor } from "@/lib/tour/steps";

export function ProductTour({
  forceStart,
  isAdmin,
}: {
  forceStart: boolean;
  isAdmin: boolean;
}) {
  const router = useRouter();
  const finishingRef = useRef(false);

  useEffect(() => {
    if (finishingRef.current) {
      return;
    }

    let driverObj: ReturnType<typeof driver> | null = null;
    let cancelled = false;

    const frame = requestAnimationFrame(() => {
      if (cancelled) {
        return;
      }

      const steps: DriveStep[] = tourStepsFor({ isAdmin })
        .filter((step) => {
          const element = document.querySelector(step.target);

          if (!(element instanceof HTMLElement)) {
            return false;
          }

          const rect = element.getBoundingClientRect();

          return (
            rect.width > 0 &&
            rect.height > 0 &&
            rect.right > 0 &&
            rect.left < window.innerWidth
          );
        })
        .map((step) => ({
          element: step.target,
          popover: {
            title: step.title,
            description: step.description,
            side: step.side,
          },
        }));

      if (steps.length === 0) {
        void completeTour().catch(() => {});
        if (forceStart) {
          router.replace("/");
        }
        return;
      }

      const overlayColor =
        getComputedStyle(document.documentElement)
          .getPropertyValue("--foreground")
          .trim() || "#000";

      driverObj = driver({
        steps,
        showProgress: true,
        progressText: "Step {{current}} of {{total}}",
        overlayColor,
        overlayOpacity: 0.55,
        stagePadding: 6,
        stageRadius: 8,
        popoverOffset: 12,
        popoverClass: "terasandi-tour",
        allowClose: true,
        overlayClickBehavior: "close",
        allowKeyboardControl: true,
        nextBtnText: "Next",
        prevBtnText: "Back",
        doneBtnText: "Done",
        onDestroyStarted: async () => {
          if (finishingRef.current) {
            return;
          }

          finishingRef.current = true;
          await completeTour().catch(() => {});
          driverObj?.destroy();

          if (forceStart) {
            router.replace("/");
          }
        },
      });

      driverObj.drive();
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      driverObj?.destroy();
    };
  }, [forceStart, isAdmin, router]);

  return null;
}
