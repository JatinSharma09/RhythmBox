import { useState, useEffect } from 'react';

/**
 * Lightweight Zero-Dependency Virtualizer Hook
 * Efficiently windows long lists without pulling heavy external dependencies
 *
 * @param {Object} options
 * @param {number} options.count - Total item count
 * @param {number} options.itemHeight - Approximate item height in pixels
 * @param {number} [options.overscan=5] - Number of items to render above/below viewport
 * @param {React.RefObject} options.containerRef - Ref to the scrollable container
 */
export function useVirtualList({ count, itemHeight, overscan = 5, containerRef }) {
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(600);

  useEffect(() => {
    const container = containerRef?.current;
    if (!container) return;

    const handleScroll = () => {
      setScrollTop(container.scrollTop);
    };

    const handleResize = () => {
      setViewportHeight(container.clientHeight);
    };

    handleResize();
    container.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleResize);

    return () => {
      container.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
    };
  }, [containerRef]);

  const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan);
  const endIndex = Math.min(
    count - 1,
    Math.floor((scrollTop + viewportHeight) / itemHeight) + overscan
  );

  const virtualItems = [];
  for (let i = startIndex; i <= endIndex; i++) {
    virtualItems.push({
      index: i,
      offsetTop: i * itemHeight,
    });
  }

  const totalHeight = count * itemHeight;

  return {
    virtualItems,
    totalHeight,
    startIndex,
    endIndex,
  };
}

export default useVirtualList;
