"use client";

import { useEffect, useRef } from "react";

// רקע של קשקושים קטנים (עיגולים, גלים, פלוסים, כוכבים) שנמשכים בעדינות לעכבר, כמו מגנט, וחוזרים למקומם.
// קל: מצייר רק כשיש תנועה, מושבת כשהמשתמש ביקש פחות תנועה, ולא מקבל אירועי עכבר בעצמו.
const COLORS = ["#6685f0", "#fb8255", "#fb6965", "#34b27b", "#f5b83d"];
const KINDS = ["circle", "wave", "plus", "star", "triangle", "dash", "ring"] as const;

type Doodle = { hx: number; hy: number; x: number; y: number; vx: number; vy: number; rot: number; size: number; color: string; kind: (typeof KINDS)[number] };

function draw(ctx: CanvasRenderingContext2D, d: Doodle) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.rotate(d.rot);
  ctx.strokeStyle = d.color;
  ctx.lineWidth = 2.2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const s = d.size;
  ctx.beginPath();
  switch (d.kind) {
    case "circle":
      ctx.fillStyle = d.color;
      ctx.arc(0, 0, s * 0.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    case "ring":
      ctx.arc(0, 0, s * 0.5, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case "wave":
      ctx.moveTo(-s, 0);
      ctx.bezierCurveTo(-s * 0.6, -s * 0.8, -s * 0.2, -s * 0.8, 0, 0);
      ctx.bezierCurveTo(s * 0.2, s * 0.8, s * 0.6, s * 0.8, s, 0);
      ctx.stroke();
      break;
    case "plus":
      ctx.moveTo(-s * 0.5, 0);
      ctx.lineTo(s * 0.5, 0);
      ctx.moveTo(0, -s * 0.5);
      ctx.lineTo(0, s * 0.5);
      ctx.stroke();
      break;
    case "dash":
      ctx.moveTo(-s * 0.6, 0);
      ctx.lineTo(s * 0.6, 0);
      ctx.stroke();
      break;
    case "triangle":
      ctx.moveTo(0, -s * 0.55);
      ctx.lineTo(s * 0.5, s * 0.4);
      ctx.lineTo(-s * 0.5, s * 0.4);
      ctx.closePath();
      ctx.stroke();
      break;
    case "star":
      for (let i = 0; i < 5; i++) {
        const a = (i * 2 * Math.PI) / 5 - Math.PI / 2;
        const b = a + Math.PI / 5;
        ctx.lineTo(Math.cos(a) * s * 0.6, Math.sin(a) * s * 0.6);
        ctx.lineTo(Math.cos(b) * s * 0.25, Math.sin(b) * s * 0.25);
      }
      ctx.closePath();
      ctx.stroke();
      break;
  }
  ctx.restore();
}

export default function DoodleField() {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const parent = canvas.parentElement as HTMLElement;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let doodles: Doodle[] = [];
    let w = 0;
    let h = 0;
    let raf = 0;
    const mouse = { x: -9999, y: -9999, active: false };

    function layout() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = parent.clientWidth;
      h = parent.clientHeight;
      canvas!.width = w * dpr;
      canvas!.height = h * dpr;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      // רשת עם סטייה אקראית (מקובעת, כדי שלא יקפצו בכל שינוי גודל).
      const gap = w < 640 ? 84 : 104;
      let seed = 7;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      doodles = [];
      for (let y = gap / 2; y < h; y += gap) {
        for (let x = gap / 2; x < w; x += gap) {
          const hx = x + (rnd() - 0.5) * gap * 0.7;
          const hy = y + (rnd() - 0.5) * gap * 0.7;
          doodles.push({
            hx, hy, x: hx, y: hy, vx: 0, vy: 0,
            rot: rnd() * Math.PI * 2,
            size: 9 + rnd() * 9,
            color: COLORS[Math.floor(rnd() * COLORS.length)],
            kind: KINDS[Math.floor(rnd() * KINDS.length)],
          });
        }
      }
      render();
    }

    function render() {
      ctx!.clearRect(0, 0, w, h);
      ctx!.globalAlpha = 0.32;
      for (const d of doodles) draw(ctx!, d);
    }

    function step() {
      let moving = false;
      const R = 170;
      for (const d of doodles) {
        let fx = (d.hx - d.x) * 0.08;
        let fy = (d.hy - d.y) * 0.08;
        if (mouse.active) {
          const dx = mouse.x - d.hx;
          const dy = mouse.y - d.hy;
          const dist = Math.hypot(dx, dy);
          if (dist < R) {
            // נמשכים לכיוון העכבר, בלי להגיע אליו: כמה שקרוב יותר, כך נמשכים יותר.
            const pull = (1 - dist / R) * 0.55 * Math.min(dist, 70);
            fx += (dx / (dist || 1)) * pull * 0.2;
            fy += (dy / (dist || 1)) * pull * 0.2;
            d.rot += (1 - dist / R) * 0.05;
          }
        }
        d.vx = (d.vx + fx) * 0.78;
        d.vy = (d.vy + fy) * 0.78;
        d.x += d.vx;
        d.y += d.vy;
        if (Math.abs(d.vx) > 0.02 || Math.abs(d.vy) > 0.02 || Math.hypot(d.x - d.hx, d.y - d.hy) > 0.3) moving = true;
      }
      render();
      raf = moving || mouse.active ? requestAnimationFrame(step) : 0;
    }

    function kick() {
      if (!raf && !document.hidden) raf = requestAnimationFrame(step);
    }

    function onMove(e: PointerEvent) {
      const r = parent.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
      mouse.active = mouse.y > -200 && mouse.y < r.height + 200;
      kick();
    }
    function onLeave() {
      mouse.active = false;
      kick();
    }

    layout();
    const ro = new ResizeObserver(layout);
    ro.observe(parent);
    if (!reduce) {
      window.addEventListener("pointermove", onMove, { passive: true });
      document.addEventListener("pointerleave", onLeave);
      window.addEventListener("blur", onLeave);
    }
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("blur", onLeave);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />;
}
