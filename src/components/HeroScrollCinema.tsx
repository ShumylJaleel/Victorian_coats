import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowDown } from 'lucide-react';
import { formatINR } from '../config/product.ts';

gsap.registerPlugin(ScrollTrigger);

interface HeroScrollCinemaProps {
  videoUrl: string;
  posterUrl: string;
  productName: string;
  price: number;
  onDiscover: () => void;
  onExploreCraft: () => void;
}

const CHAPTERS = [
  {
    range: [0.22, 0.45] as const,
    title: 'Silver Ornamental Embroidery',
    detail: 'Symmetrical scrolled metalwork stitching framing the lapel, placket, and structured collar edge.',
  },
  {
    range: [0.46, 0.68] as const,
    title: 'Midnight-Blue Waistcoat & Buttons',
    detail: 'Contrast patterned inner panel set with engraved antique-silver closures.',
  },
  {
    range: [0.69, 0.99] as const,
    title: 'Extended Split Tails',
    detail: 'Architectural cutaway back accented with a silver ornamental crest and deep patterned cuffs.',
  },
];

export function HeroScrollCinema({
  videoUrl,
  posterUrl,
  productName,
  price,
  onDiscover,
  onExploreCraft,
}: HeroScrollCinemaProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const rafRef = useRef<number | null>(null);
  const targetTimeRef = useRef<number>(0);
  const currentTimeRef = useRef<number>(0);
  const [videoReady, setVideoReady] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [progress, setProgress] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mediaQuery.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mediaQuery.addEventListener('change', onChange);
    return () => mediaQuery.removeEventListener('change', onChange);
  }, []);

  useLayoutEffect(() => {
    const video = videoRef.current;
    const section = sectionRef.current;
    if (!video || !section || reducedMotion || videoError) return;

    let active = true;

    const handleLoadedMetadata = () => {
      if (!active) return;
      video.pause();
      try {
        video.currentTime = 0.001;
      } catch {
        // Browser may defer initial seek until first interaction
      }
      setVideoReady(true);
    };

    const handleCanPlay = () => {
      if (!active) return;
      setVideoReady(true);
    };

    const handleError = () => {
      if (!active) return;
      setVideoError(true);
    };

    if (video.readyState >= 1) {
      handleLoadedMetadata();
    } else {
      video.addEventListener('loadedmetadata', handleLoadedMetadata);
      video.addEventListener('canplay', handleCanPlay);
      video.addEventListener('error', handleError);
    }

    // Smooth scrubbing loop decoupled from wheel burst frequency
    const tick = () => {
      if (!active) return;
      const diff = targetTimeRef.current - currentTimeRef.current;
      if (Math.abs(diff) > 0.008 && video.readyState >= 2 && !video.seeking) {
        currentTimeRef.current += diff * 0.22;
        try {
          video.currentTime = Math.max(0, Math.min(video.duration || 15, currentTimeRef.current));
        } catch {
          // Ignore transient seek guard errors during metadata warmup
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    // Track progress across the tall wrapper without GSAP reparenting the React DOM node
    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: section,
        start: 'top top',
        end: 'bottom bottom',
        scrub: true,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          if (!active) return;
          const p = self.progress;
          setProgress(p);
          const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 15;
          targetTimeRef.current = p * Math.max(0.1, duration - 0.05);
        },
      });
    }, sectionRef);

    return () => {
      active = false;
      video.removeEventListener('loadedmetadata', handleLoadedMetadata);
      video.removeEventListener('canplay', handleCanPlay);
      video.removeEventListener('error', handleError);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      ctx.revert();
    };
  }, [reducedMotion, videoError, videoUrl]);

  const activeChapter = CHAPTERS.find(
    (ch) => progress >= ch.range[0] && progress <= ch.range[1],
  );
  const introOpacity = reducedMotion ? 1 : Math.max(0, 1 - progress * 4.6);

  return (
    <section
      id="cinema"
      ref={sectionRef}
      className={`relative w-full bg-[#080808] ${
        reducedMotion ? 'h-screen' : 'h-[280vh] md:h-[360vh]'
      }`}
      aria-label="The Victorian Gothic Tailcoat cinematic presentation"
    >
      <div className="sticky top-0 h-screen w-full overflow-hidden bg-[#080808]">
      {/* Poster layer guarantees immediate hero visibility with zero black frame */}
      <img
        src={posterUrl}
        alt={`${productName} framed in a vaulted Gothic hall`}
        referrerPolicy="no-referrer"
        className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-700 ${
          videoReady && !reducedMotion && !videoError ? 'opacity-0' : 'opacity-100'
        }`}
      />

      {/* Scroll-scrubbed cinematic film */}
      {!reducedMotion && !videoError && (
        <video
          ref={videoRef}
          src={videoUrl}
          poster={posterUrl}
          muted
          playsInline
          preload="metadata"
          disablePictureInPicture
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
      )}

      {/* Subtle metadata loading indicator while video initializes */}
      {!videoReady && !reducedMotion && !videoError && (
        <div className="pointer-events-none absolute top-24 right-6 z-20 flex items-center gap-2 text-[11px] tracking-[0.14em] text-[#C8CCD2] uppercase">
          <span>Preparing film</span>
        </div>
      )}

      {/* Measured contrast scrim for WCAG AA legibility across all frames */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080808] via-[#080808]/35 to-[#080808]/65"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#080808]/75 via-transparent to-[#080808]/35"
      />

      {/* Opening hero headline, price & CTAs */}
      <div
        style={{ opacity: introOpacity, pointerEvents: introOpacity > 0.15 ? 'auto' : 'none' }}
        className="relative z-10 mx-auto flex h-full max-w-7xl flex-col justify-end px-6 pb-20 md:px-10 md:pb-24 transition-opacity duration-150"
      >
        <div className="max-w-2xl">
          <p className="mb-4 text-[12px] tracking-[0.18em] text-[#C8CCD2] uppercase">
            Single-Edition Menswear <span aria-hidden="true" className="mx-2 text-[#A39D92]">·</span> {formatINR(price)} INR
          </p>
          <h1 className="font-serif text-[clamp(2.5rem,5.4vw,4.5rem)] font-medium leading-[1.03] tracking-[0.01em] text-[#E8E3D9]">
            {productName}
          </h1>
          <p className="mt-5 max-w-xl text-[15px] leading-[1.7] text-[#CFC9BE]">
            Black tailored silhouette with silver ornamental scroll embroidery, midnight-blue patterned detailing, and extended split tails.
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={onDiscover}
              className="cursor-pointer bg-[#E8E3D9] px-7 py-3.5 text-[12px] font-medium tracking-[0.15em] text-[#080808] uppercase whitespace-nowrap shrink-0 transition-colors hover:bg-[#C8CCD2]"
            >
              Discover the Collection
            </button>
            <button
              type="button"
              onClick={onExploreCraft}
              className="cursor-pointer border border-[#E8E3D9]/40 px-7 py-3.5 text-[12px] font-medium tracking-[0.15em] text-[#E8E3D9] uppercase whitespace-nowrap shrink-0 transition-colors hover:border-[#E8E3D9] hover:bg-[#111111]/80"
            >
              Explore the Craftsmanship
            </button>
          </div>
        </div>
      </div>

      {/* Scroll-synchronized chapter annotation */}
      {!reducedMotion && activeChapter && (
        <div
          key={activeChapter.title}
          className="pointer-events-none absolute inset-x-0 bottom-16 z-10 mx-auto max-w-7xl px-6 md:px-10"
        >
          <div className="max-w-md border-t border-[#C8CCD2]/40 pt-4">
            <h2 className="font-serif text-3xl font-medium text-[#E8E3D9]">
              {activeChapter.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#CFC9BE]">
              {activeChapter.detail}
            </p>
          </div>
        </div>
      )}

      {/* Minimal scroll progress hairline & cue */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 pb-4 text-[11px] tracking-[0.16em] text-[#A39D92] uppercase md:px-10">
          <span className="flex items-center gap-2">
            {!reducedMotion ? (
              <>
                <ArrowDown className="h-3.5 w-3.5 text-[#C8CCD2]" />
                <span>Scroll to scrub film</span>
              </>
            ) : (
              <span>Reduced motion mode</span>
            )}
          </span>
          <span className="font-mono tabular-nums text-[#C8CCD2]">
            {reducedMotion ? '100%' : `${Math.round(progress * 100)}%`}
          </span>
        </div>
        <div className="h-[2px] w-full bg-[#E8E3D9]/10">
          <div
            className="h-full origin-left bg-[#C8CCD2] transition-transform duration-75"
            style={{ transform: `scaleX(${reducedMotion ? 1 : progress})` }}
          />
        </div>
      </div>
      </div>
    </section>
  );
}
