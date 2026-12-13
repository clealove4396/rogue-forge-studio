import React from 'react';
import welcomeHeroImg from '../assets/welcome-hero.jpg';

export const WelcomeHeroArt: React.FC = () => {
  return (
    <div className="relative w-full aspect-[16/10] rounded-2xl overflow-hidden border border-white/15 bg-black/30 select-none group">
      <img
        src={welcomeHeroImg}
        alt="RogueForge Studio"
        draggable={false}
        className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.03]"
      />
      {/* Subtle bottom vignette & glass specular sheen */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(255,255,255,0.08) 0%, transparent 28%, rgba(10,12,20,0.42) 100%)',
        }}
      />
    </div>
  );
};
