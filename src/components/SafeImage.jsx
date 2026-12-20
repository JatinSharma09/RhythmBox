import React, { useState, useRef, useEffect } from "react";
import { MdMusicNote } from "react-icons/md";

/**
 * Resilient image component that fades artwork in smoothly (opacity 0 -> 1)
 * over a stable container and renders a clean themed fallback glyph on error.
 */
const SafeImage = ({
  src,
  alt = "",
  className = "",
  fallbackClassName = "",
  iconSize = 24,
  onLoad,
  onError,
  ...rest
}) => {
  const [failedSrc, setFailedSrc] = useState(null);
  const [loadedSrc, setLoadedSrc] = useState(null);
  const imgRef = useRef(null);

  useEffect(() => {
    if (src && imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
      setLoadedSrc(src);
    }
  }, [src]);

  const isInvalid = !src || failedSrc === src;

  if (isInvalid) {
    return (
      <div
        role={alt ? "img" : undefined}
        aria-label={alt || undefined}
        aria-hidden={alt ? undefined : true}
        className={`flex items-center justify-center bg-tint text-ink-subtle select-none ${fallbackClassName || className}`}
      >
        <MdMusicNote size={iconSize} />
      </div>
    );
  }

  const isLoaded = loadedSrc === src;

  return (
    <img
      ref={imgRef}
      src={src}
      alt={alt}
      onLoad={(e) => {
        setLoadedSrc(src);
        onLoad?.(e);
      }}
      onError={(e) => {
        setFailedSrc(src);
        onError?.(e);
      }}
      className={`${className} transition-opacity duration-[var(--dur-base)] ease-[var(--ease-snappy)] ${
        isLoaded ? "opacity-100" : "opacity-0"
      }`}
      {...rest}
    />
  );
};

export default React.memo(SafeImage);
