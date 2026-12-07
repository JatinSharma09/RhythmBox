import React from "react";
import { useNavigate } from "react-router-dom";
import { MdArrowBack } from "react-icons/md";
import SafeImage from "./SafeImage";

const MediaHeroHeader = ({
  image,
  alt,
  eyebrow,
  title,
  meta,
  description,
  circular = false,
  actions,
}) => {
  const navigate = useNavigate();

  return (
    <div className="relative">
      {/* Subtle Ambient Artwork Glow (Enhanced gently in Liquid Glass) */}
      <div
        className="absolute -inset-x-4 md:-inset-x-8 -top-4 h-72 sm:h-80 md:h-96 blur-3xl opacity-25 pointer-events-none"
        style={{
          backgroundImage: image ? `url(${image})` : "none",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      />
      <div className="absolute -inset-x-4 md:-inset-x-8 -top-4 h-72 sm:h-80 md:h-96 bg-gradient-to-b from-background/30 via-background/80 to-background pointer-events-none" />

      <div className="relative z-10 space-y-6 pt-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-tint hover:bg-tint-hover border border-line text-xs font-semibold text-ink transition-colors cursor-pointer"
        >
          <MdArrowBack size={16} />
          Back
        </button>

        <div className="flex flex-col md:flex-row items-center md:items-end gap-5 sm:gap-6 text-center md:text-left">
          <SafeImage
            src={image}
            alt={alt}
            width="224"
            height="224"
            iconSize={48}
            className={`w-36 h-36 sm:w-44 sm:h-44 md:w-52 md:h-52 object-cover shadow-2xl border border-line-strong bg-tint flex-shrink-0 ${
              circular ? "rounded-full" : "rounded-2xl"
            }`}
          />

          <div className="flex-1 min-w-0 space-y-2.5">
            {eyebrow && (
              <div className="flex items-center justify-center md:justify-start">
                {typeof eyebrow === "string" ? (
                  <span className="inline-block px-3 py-1 rounded-full bg-tint border border-line text-primary text-[11px] font-bold uppercase tracking-wider">
                    {eyebrow}
                  </span>
                ) : (
                  eyebrow
                )}
              </div>
            )}

            <h1 className="text-2xl sm:text-4xl md:text-5xl font-display font-bold text-ink tracking-tight line-clamp-2">
              {title}
            </h1>

            {description && (
              <p className="text-xs sm:text-sm text-ink-muted line-clamp-2 max-w-2xl mx-auto md:mx-0">
                {description}
              </p>
            )}

            {meta && (
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5 text-xs md:text-sm text-ink-muted">
                {meta}
              </div>
            )}

            {actions && (
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5 pt-2">
                {actions}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default MediaHeroHeader;
