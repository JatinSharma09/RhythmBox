import React, { useState, useEffect } from 'react';
import { extractArtworkColors } from '../utils/artworkColors';

const AppleMusicBackground = ({ currentSong, isPlaying = true, className = '' }) => {
  const [palette, setPalette] = useState({
    primary: '#1e3a8a',
    secondary: '#4c1d95',
    accent: '#064e3b',
    glow: 'rgba(59, 130, 246, 0.45)',
  });

  const imageUrl = currentSong?.image || '';
  const trackKey = (currentSong?.title || '') + (currentSong?.artist || '');

  useEffect(() => {
    let isCancelled = false;
    extractArtworkColors(imageUrl, trackKey).then((colors) => {
      if (!isCancelled && colors) {
        setPalette(colors);
      }
    });
    return () => {
      isCancelled = true;
    };
  }, [imageUrl, trackKey]);

  const playState = isPlaying ? 'running' : 'paused';

  return (
    <div className={`absolute inset-0 overflow-hidden pointer-events-none select-none bg-[#09090B] ${className}`}>
      {/* Keyframe Styles for Organic Apple Music Fluid Motion */}
      <style>{`
        @keyframes appleOrb1 {
          0% { transform: translate(-10%, -10%) scale(1) rotate(0deg); }
          50% { transform: translate(15%, 20%) scale(1.25) rotate(180deg); }
          100% { transform: translate(-10%, -10%) scale(1) rotate(360deg); }
        }
        @keyframes appleOrb2 {
          0% { transform: translate(15%, -15%) scale(1.1) rotate(0deg); }
          50% { transform: translate(-20%, 15%) scale(0.9) rotate(-180deg); }
          100% { transform: translate(15%, -15%) scale(1.1) rotate(-360deg); }
        }
        @keyframes appleOrb3 {
          0% { transform: translate(5%, 25%) scale(0.95); }
          50% { transform: translate(-15%, -20%) scale(1.3); }
          100% { transform: translate(5%, 25%) scale(0.95); }
        }
        @keyframes appleCenterPulse {
          0%, 100% { transform: translate(-50%, -50%) scale(1) rotate(0deg); opacity: 0.55; }
          50% { transform: translate(-50%, -50%) scale(1.2) rotate(180deg); opacity: 0.85; }
        }
      `}</style>

      {/* Fluid Orb 1: Primary Vibrant Color (Top Left/Center) */}
      <div
        className="absolute top-[-10%] left-[-15%] w-[85vw] h-[85vw] max-w-[700px] max-h-[700px] rounded-full opacity-65 will-change-transform transition-colors duration-1000"
        style={{
          backgroundColor: palette.primary,
          filter: 'blur(90px) saturate(2.0)',
          animation: 'appleOrb1 26s ease-in-out infinite',
          animationPlayState: playState,
        }}
      />

      {/* Fluid Orb 2: Secondary Harmonic Color (Top Right/Center) */}
      <div
        className="absolute top-[5%] right-[-15%] w-[80vw] h-[80vw] max-w-[650px] max-h-[650px] rounded-full opacity-60 will-change-transform transition-colors duration-1000"
        style={{
          backgroundColor: palette.secondary,
          filter: 'blur(95px) saturate(1.9)',
          animation: 'appleOrb2 30s ease-in-out infinite',
          animationPlayState: playState,
        }}
      />

      {/* Fluid Orb 3: Accent/Deep Color (Bottom Center/Right) */}
      <div
        className="absolute bottom-[-15%] left-[10%] w-[90vw] h-[90vw] max-w-[750px] max-h-[750px] rounded-full opacity-55 will-change-transform transition-colors duration-1000"
        style={{
          backgroundColor: palette.accent,
          filter: 'blur(100px) saturate(2.1)',
          animation: 'appleOrb3 34s ease-in-out infinite',
          animationPlayState: playState,
        }}
      />

      {/* Center Artwork Glow Disc (Rotates organically behind artwork) */}
      <div
        className="absolute top-1/2 left-1/2 w-[70vw] h-[70vw] max-w-[500px] max-h-[500px] rounded-full pointer-events-none transition-all duration-1000"
        style={{
          backgroundImage: imageUrl ? `url(${imageUrl})` : 'none',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          filter: 'blur(65px) saturate(2.4)',
          animation: 'appleCenterPulse 22s ease-in-out infinite',
          animationPlayState: playState,
        }}
      />

      {/* Deep Atmosphere Vignette Overlay for Readability */}
      <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/25 to-black/75" />
      <div className="absolute inset-0 bg-black/20 backdrop-blur-[0.5px]" />
    </div>
  );
};

export default React.memo(AppleMusicBackground);
