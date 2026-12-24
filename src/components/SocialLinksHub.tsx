import React from 'react';
import type {
  DesignBorderRadius,
  PlatformSocialLinks,
  SocialPlatformKey,
} from '../types';
import {
  buildSocialHref,
  getButtonRadiusClass,
  SOCIAL_CHANNEL_META,
  SOCIAL_PLATFORM_ORDER,
} from '../utils/themeDesign';

interface SocialLinksHubProps {
  socialLinks?: Partial<PlatformSocialLinks>;
  variant?: 'contact' | 'footer';
  primaryColor?: string;
  accentColor?: string;
  borderRadius?: DesignBorderRadius;
}

const SocialIconSvg: React.FC<{ channel: SocialPlatformKey }> = ({ channel }) => {
  switch (channel) {
    case 'whatsapp':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
          <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.82 14.12c-.24.68-1.42 1.3-1.97 1.38-.52.08-1.18.11-1.91-.12-.45-.14-1.02-.34-1.75-.66-3.07-1.32-5.08-4.41-5.23-4.62-.15-.2-1.25-1.66-1.25-3.17s.79-2.25 1.07-2.55c.28-.31.61-.39.81-.39.2 0 .41 0 .59.01.19.01.44-.07.69.53.26.62.88 2.15.96 2.31.08.16.13.34.03.54-.1.2-.15.33-.3.51-.15.17-.32.39-.45.52-.15.15-.31.32-.13.62.17.31.78 1.28 1.67 2.08 1.15 1.02 2.12 1.34 2.43 1.49.31.15.49.13.67-.08.18-.21.77-.9.98-1.21.21-.31.41-.26.69-.15.28.1 1.78.84 2.08.99.31.15.51.23.59.36.07.13.07.75-.17 1.43z" />
        </svg>
      );
    case 'facebook':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
          <path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.87.24-1.46 1.5-1.46h1.6V4.95c-.28-.04-1.23-.12-2.34-.12-2.31 0-3.89 1.41-3.89 4v2.17H7.7v3h2.67v8h3.13z" />
        </svg>
      );
    case 'x':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
          <path d="M7.8 2h8.4C19.4 2 22 4.6 22 7.8v8.4a5.8 5.8 0 0 1-5.8 5.8H7.8C4.6 22 2 19.4 2 16.2V7.8A5.8 5.8 0 0 1 7.8 2m-.2 2A3.6 3.6 0 0 0 4 7.6v8.8C4 18.39 5.61 20 7.6 20h8.8a3.6 3.6 0 0 0 3.6-3.6V7.6C20 5.61 18.39 4 16.4 4H7.6m9.65 1.5a1.25 1.25 0 0 1 1.25 1.25A1.25 1.25 0 0 1 17.25 8 1.25 1.25 0 0 1 16 6.75a1.25 1.25 0 0 1 1.25-1.25M12 7a5 5 0 0 1 5 5 5 5 0 0 1-5 5 5 5 0 0 1-5-5 5 5 0 0 1 5-5m0 2a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3z" />
        </svg>
      );
    case 'telegram':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
          <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
        </svg>
      );
    case 'youtube':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
          <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
        </svg>
      );
    case 'email':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
          <path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z" />
        </svg>
      );
    case 'phone':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
          <path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.57 3.58.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.46.57 3.58a1 1 0 0 1-.25 1.01l-2.2 2.2z" />
        </svg>
      );
  }
};

export const SocialLinksHub: React.FC<SocialLinksHubProps> = ({
  socialLinks,
  variant = 'contact',
  borderRadius = 'medium',
}) => {
  if (!socialLinks) return null;

  const activeChannels = SOCIAL_PLATFORM_ORDER.map((key) => {
    const entry = socialLinks[key];
    if (!entry || !entry.visible || !entry.value.trim()) return null;
    const href = buildSocialHref(key, entry.value);
    if (!href) return null;
    const meta = SOCIAL_CHANNEL_META[key];
    return {
      key,
      href,
      value: entry.value.trim(),
      label: meta.label,
      brandColor: meta.brandColor,
      isExternal: key !== 'email' && key !== 'phone',
    };
  }).filter((item): item is NonNullable<typeof item> => item !== null);

  if (activeChannels.length === 0) return null;

  const btnRadius = getButtonRadiusClass(borderRadius);

  if (variant === 'footer') {
    return (
      <div className="flex flex-wrap items-center gap-2.5" aria-label="حسابات التواصل الاجتماعي">
        {activeChannels.map((ch) => (
          <a
            key={ch.key}
            href={ch.href}
            target={ch.isExternal ? '_blank' : undefined}
            rel={ch.isExternal ? 'noopener noreferrer' : undefined}
            aria-label={ch.label}
            title={`${ch.label}: ${ch.value}`}
            className={`w-10 h-10 ${btnRadius} border border-light-outline-variant bg-light-surface text-light-on-surface-variant flex items-center justify-center transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-light-primary`}
            style={{ color: ch.brandColor }}
          >
            <SocialIconSvg channel={ch.key} />
          </a>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3" aria-label="قنوات التواصل والدعم المباشر">
      {activeChannels.map((ch) => (
        <a
          key={ch.key}
          href={ch.href}
          target={ch.isExternal ? '_blank' : undefined}
          rel={ch.isExternal ? 'noopener noreferrer' : undefined}
          aria-label={`${ch.label} — ${ch.value}`}
          className={`group inline-flex items-center gap-2.5 px-3.5 py-2.5 min-h-[44px] ${btnRadius} border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-sm`}
        >
          <span
            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110"
            style={{ backgroundColor: `${ch.brandColor}14`, color: ch.brandColor }}
          >
            <SocialIconSvg channel={ch.key} />
          </span>
          <span className="flex flex-col text-right min-w-0">
            <span className="font-label text-label-sm text-light-on-surface whitespace-nowrap">
              {ch.label.split('(')[0].trim()}
            </span>
            <span
              dir="ltr"
              className="font-body text-body-sm text-light-on-surface-variant truncate max-w-[140px] text-right tabular-nums"
            >
              {ch.value.replace(/^https?:\/\/(www\.)?/i, '')}
            </span>
          </span>
        </a>
      ))}
    </div>
  );
};
