"use client";

// The 2027 theme on Home: a mason chisels "Take Shape" into form, then this
// quarter's practice and a question to write on. Hidden until lib/take-shape.ts
// says otherwise.

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { LETTERS, STONE_SVG } from "@/lib/take-shape-art";
import { currentQuarter, QUARTERS, takeShapeLive } from "@/lib/take-shape";
import "./take-shape.css";

const ART = { __html: STONE_SVG };
const clamp = (v: number) => Math.max(0, Math.min(1, v));

const subscribe = (cb: () => void) => {
  const id = setInterval(cb, 60_000);
  return () => clearInterval(id);
};
// -1: hidden. Otherwise the current quarter.
const getSnapshot = () => (takeShapeLive(Date.now()) ? currentQuarter(Date.now()) : -1);
const getServerSnapshot = () => -1;

export default function TakeShape() {
  const quarter = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  if (quarter < 0) return null;
  return (
    <div className="ts">
      <Mason />
      <Year current={quarter} />
      <Question />
    </div>
  );
}

/** Loops the chiselling while the section is on screen; returns a pause/play switch. */
function useMason(ref: React.RefObject<HTMLElement | null>, onDone: (done: boolean) => void) {
  const control = useRef<(paused: boolean) => void>(() => {});

  useEffect(() => {
    const section = ref.current;
    const art = section?.querySelector<SVGSVGElement>(".ts-stone");
    const man = section?.querySelector<SVGGElement>("#ts-mason");
    const ladder = section?.querySelector<SVGPathElement>("#ts-ladder");
    if (!section || !art || !man || !ladder) return;

    const letters = [...art.querySelectorAll<SVGGElement>(".ts-letter")].map((el) => ({
      clip: el.querySelector<SVGRectElement>("clipPath rect"),
      plugs: [...el.querySelectorAll<SVGPathElement>(".ts-plug")],
    }));
    const clips = [...art.querySelectorAll<SVGRectElement>("clipPath rect")];
    const full = art.getAttribute("viewBox")!.split(" ").map(Number);
    const tall = () => window.innerWidth < window.innerHeight;
    let now = 0;
    let frame = 0;
    let wait: number | undefined;
    let running = false;
    let paused = false;
    let visible = false;
    let view = full.slice();

    // p: 0 = rough blocks, 9 = every letter shaped
    const chisel = (p: number) => {
      now = p;
      LETTERS.forEach((g, i) => {
        const t = clamp(p - i);
        const x = g.x - 60 + (g.w + 120) * t;
        clips[i].setAttribute("x", String(x));
        clips[i].setAttribute("width", String(Math.max(0, g.x + g.w + 60 - x)));
        letters[i].plugs.forEach((plug, j) => {
          const fall = clamp((t - 0.2 - j * 0.18) / 0.22);
          plug.style.transform = `translate(${(j % 2 ? 60 : -60) * fall}px,${420 * fall * fall}px)`;
          plug.style.opacity = String(1 - fall);
        });
      });
      const g = LETTERS[Math.min(LETTERS.length - 1, Math.floor(p))];
      const scale = tall() && p >= LETTERS.length ? 1.45 : 1.25;
      man.style.transform = `translate(${g.tip[0]}px,${g.tip[1]}px) scale(${scale})`;
      const foot = 216;
      const low = Math.max(foot + 20, (g.base - g.tip[1]) / scale + 14);
      let d = `M96 ${foot}L80 ${low}M200 ${foot}L216 ${low}M86 ${foot}H210`;
      for (let y = foot + 38; y < low - 8; y += 38) {
        const spread = (16 * (y - foot)) / (low - foot);
        d += `M${96 - spread} ${y}H${200 + spread}`;
      }
      ladder.setAttribute("d", d);
    };

    // On tall screens the view follows the letter being worked, then pulls back.
    const aim = () => {
      if (!tall() || now <= 0 || now >= LETTERS.length) return full;
      const g = LETTERS[Math.floor(now)];
      const w = 1400;
      const h = (w * art.clientHeight) / art.clientWidth;
      return [g.x + g.w / 2 + 90 - w / 2, g.base - 340 - h / 2, w, h];
    };

    const stop = () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(wait);
      running = false;
      art.removeAttribute("data-reset");
    };

    // Hold the finished word, fade it out, then start on the rough blocks again.
    const again = () => {
      wait = window.setTimeout(() => {
        art.setAttribute("data-reset", "");
        wait = window.setTimeout(play, 700);
      }, 3500);
    };

    const play = () => {
      cancelAnimationFrame(frame);
      running = true;
      view = full.slice();
      art.setAttribute("viewBox", view.join(" "));
      chisel(0);
      art.removeAttribute("data-reset");
      let start: number | undefined;
      let last: number | undefined;
      const step = (time: number) => {
        start ??= time;
        const dt = time - (last ?? time);
        last = time;
        const p = Math.min(LETTERS.length, Math.max(0, ((time - start - 500) / 6000) * LETTERS.length));
        chisel(p);
        const to = aim();
        const ease = 1 - Math.exp(-dt / 170);
        view = view.map((v, n) => v + (to[n] - v) * ease);
        art.setAttribute("viewBox", view.join(" "));
        if (p >= LETTERS.length) onDone(true);
        if (p < LETTERS.length || view.some((v, n) => Math.abs(v - to[n]) > 1)) frame = requestAnimationFrame(step);
        else {
          art.setAttribute("viewBox", full.join(" "));
          again();
        }
      };
      frame = requestAnimationFrame(step);
    };

    const finish = () => {
      stop();
      art.setAttribute("viewBox", full.join(" "));
      chisel(LETTERS.length);
      onDone(true);
    };

    control.current = (next) => {
      paused = next;
      if (paused) finish();
      else if (visible) play();
    };

    let observer: IntersectionObserver | undefined;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      chisel(LETTERS.length);
      queueMicrotask(() => onDone(true));
    } else {
      chisel(0);
      observer = new IntersectionObserver(
        ([entry]) => {
          // start once most of it is on screen; rest only when it has gone completely
          if (entry.intersectionRatio >= 0.6) {
            visible = true;
            if (!running && !paused) play();
          } else if (!entry.isIntersecting) {
            visible = false;
            stop();
          }
        },
        { threshold: [0, 0.6] }
      );
      observer.observe(section);
    }
    const resize = () => chisel(now);
    window.addEventListener("resize", resize);
    return () => {
      stop();
      observer?.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, [ref, onDone]);

  return useCallback((paused: boolean) => control.current(paused), []);
}

function Mason() {
  const ref = useRef<HTMLElement>(null);
  const [done, setDone] = useState(false);
  const [paused, setPaused] = useState(false);
  const setMotion = useMason(ref, setDone);

  return (
    <section ref={ref} className="ts-clay" data-done={done ? "" : undefined} aria-labelledby="ts-title">
      <picture>
        <source media="(max-aspect-ratio: 1/1)" srcSet="/images/take-shape/sweep-tall.jpg" />
        <img className="ts-texture" src="/images/take-shape/sweep-wide.jpg" alt="" loading="lazy" />
      </picture>
      <div className="ts-art" dangerouslySetInnerHTML={ART} />
      <div className="ts-caption">
        <p className="ts-label">A year of formation · 2027</p>
        <h2 id="ts-title" className="ts-title">
          Christ formed in us.
        </h2>
        <p className="ts-ref">Galatians 4:19</p>
        <button
          type="button"
          className="ts-again"
          onClick={() => {
            setMotion(!paused);
            setPaused(!paused);
          }}
        >
          {paused ? "▶ Play" : "❚❚ Pause"}
        </button>
      </div>
    </section>
  );
}

function Year({ current }: { current: number }) {
  const [chosen, setChosen] = useState<number | null>(null);
  const shown = chosen ?? current;
  const q = QUARTERS[shown];

  return (
    <section className="ts-year">
      <div className="ts-wrap">
        <p className="ts-label">The year takes shape</p>
        <div className="ts-quarters">
          {QUARTERS.map((item, i) => (
            <button key={item.name} type="button" aria-pressed={i === shown} data-later={i > current ? "" : undefined} onClick={() => setChosen(i)}>
              <svg viewBox="-122 -212 244 218" aria-hidden="true">
                <path d="M-118 0L-106 -130L-36 -206L68 -190L118 -98L118 -8Z" />
              </svg>
              <strong>{item.name}</strong>
              <small>{item.dates}</small>
            </button>
          ))}
        </div>
        {shown <= current && q.scripture ? (
          <div className="ts-week">
            <div>
              <p className="ts-label">{shown === current ? "This quarter" : q.name}</p>
              <h3 className="ts-scripture">{q.scripture}</h3>
            </div>
            <div>
              <h4>{q.practice}</h4>
              <p>{q.how}</p>
              <div className="ts-links">
                <Link className="ts-btn" href="/messages">
                  Watch a message
                </Link>
                <a className="ts-btn ts-btn--ghost" href="/calendar">
                  Church calendar
                </a>
              </div>
            </div>
          </div>
        ) : (
          <p className="ts-later">
            {shown > current ? `${q.name} opens on ${q.opens} with its Scripture and practice.` : `${q.name}’s Scripture and practice are coming soon.`}
          </p>
        )}
      </div>
    </section>
  );
}

/** What people write stays in their browser; it is only drawn into an image they save. */
function Question() {
  const [living, setLiving] = useState("");
  const [helping, setHelping] = useState("");

  const save = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const family = getComputedStyle(document.body).fontFamily;
    ctx.fillStyle = "#A94D2B";
    ctx.fillRect(0, 0, 1080, 1350);
    ctx.fillStyle = "#F4EFE4";
    ctx.textBaseline = "top";
    const write = (text: string, y: number, size: number, weight: number) => {
      ctx.font = `${weight} ${size}px ${family}`;
      let line = "";
      for (const word of text.split(/\s+/)) {
        for (const part of word.match(/.{1,24}/g) ?? []) {
          const next = line ? `${line} ${part}` : part;
          if (ctx.measureText(next).width > 900 && line) {
            ctx.fillText(line, 90, y);
            y += size * 1.3;
            line = part;
          } else line = next;
        }
      }
      ctx.fillText(line, 90, y);
      return y + size * 1.3;
    };
    let y = write("Where is Jesus taking shape in the way I live?", 90, 56, 800);
    y = write(living || " ", y + 24, 42, 500);
    y = write("Who am I helping follow Him?", y + 50, 44, 800);
    write(helping || " ", y + 16, 42, 500);
    write("TAKE SHAPE · A year of formation", 1220, 34, 700);
    const link = document.createElement("a");
    link.download = "take-shape.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  return (
    <section className="ts-ask">
      <picture>
        <source media="(max-aspect-ratio: 1/1)" srcSet="/images/take-shape/ask-tall.jpg" />
        <img className="ts-texture" src="/images/take-shape/ask-wide.jpg" alt="" loading="lazy" />
      </picture>
      <div className="ts-wrap">
        <h2>Where is Jesus taking shape in the way I live?</h2>
        <label htmlFor="ts-living">Write it down</label>
        <textarea id="ts-living" maxLength={220} value={living} onChange={(e) => setLiving(e.target.value)} placeholder="At home, under pressure, in how I serve …" />
        <label htmlFor="ts-helping">Who am I helping follow Him?</label>
        <textarea id="ts-helping" maxLength={120} value={helping} onChange={(e) => setHelping(e.target.value)} placeholder="One name" />
        <button type="button" className="ts-btn ts-btn--light" onClick={save}>
          Save as an image
        </button>
        <small>What you write stays on your device. Nothing is sent to us.</small>
      </div>
    </section>
  );
}
