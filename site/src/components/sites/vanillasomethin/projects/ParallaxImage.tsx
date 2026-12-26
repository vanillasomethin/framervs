"use client";

import { motion, useScroll, useTransform } from "motion/react";
import Image from "next/image";

/**
 * Detail cover. A 600px window (400px on phones) over a 1200px (800px) frame that is 105% wide,
 * centred, with the image contained inside it. The frame drifts up by 10% of the page scroll,
 * the source's "Parallax Image" scroll transform.
 */
export function ParallaxImage({ src, alt, position, fit }: { src: string; alt: string; position?: string; fit?: "contain" }) {
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, (v) => v * -0.1);
  // The window shows half the frame's height. A focus point moves the frame so that point sits in
  // the window (clamped to the frame's edges); "whole photo" shrinks the frame to the window.
  const focusY = position ? Number.parseFloat(position.split(" ")[1]) : 50;
  const frame = fit === "contain" ? { top: "0%", height: "100%" } : position ? { top: `clamp(-100%, ${50 - focusY * 2}%, 0%)`, height: "200%" } : undefined;

  return (
    <div className="relative h-[400px] w-full overflow-hidden min-[810px]:h-[600px]">
      <motion.div
        // Whole photo: no drift, or the scroll would slide its edges out of the window.
        style={fit === "contain" ? frame : frame ? { y, ...frame } : { y }}
        className="absolute top-[-200px] left-[-2.5%] h-[800px] w-[105%] min-[810px]:top-[-300px] min-[810px]:h-[1200px]"
      >
        <Image src={src} alt={alt} fill priority sizes="105vw" className="object-contain" style={position ? { objectPosition: position } : undefined} />
      </motion.div>
    </div>
  );
}
