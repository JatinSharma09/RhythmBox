import React, { useState } from "react";
import { MdMusicNote } from "react-icons/md";

/**
 * Resilient image component that renders a clean themed fallback glyph
 * instead of a broken browser image icon if src is missing or fails to load.
 */
const SafeImage = ({
  src,
  alt = "",
  className = "",
  fallbackClassName = "",
  iconSize = 24,
  ...rest
}) => {
  const [failedSrc, setFailedSrc] = useState(null);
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

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      onError={() => setFailedSrc(src)}
      {...rest}
    />
  );
};

export default React.memo(SafeImage);
