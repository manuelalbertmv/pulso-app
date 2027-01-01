/**
 * PULSO Design System — 3-Layer Token Architecture
 * Primitive → Semantic → Component
 * Visual Language: OBSIDIAN GLASS + LIQUID GLASS + NEON VIOLET
 */

export const primitive = {
  color: {
    obsidianBlack: '#09090D',
    deepObsidian: '#101016',
    glassSurface: '#17151F',
    secondaryGlass: '#201B2B',
    elevatedGlass: '#272136',
    neonViolet: '#8B5CF6',
    electricPurple: '#A855F7',
    crystalLavender: '#C4A7FF',
    deepViolet: '#5B21B6',
    softWhite: '#F5F3FA',
    secondaryText: '#A5A0B0',
    mutedText: '#7A748A',
    emerald: '#34D399',
    amber: '#FBBF24',
    rose: '#FB7185',
    sky: '#60A5FA',
  },
  alpha: {
    glassBase: 'rgba(23, 21, 31, 0.72)',
    glassElevated: 'rgba(32, 27, 43, 0.78)',
    glassDeep: 'rgba(16, 16, 22, 0.84)',
    glassOverlay: 'rgba(9, 9, 13, 0.82)',
    glassHighlightTop: 'rgba(196, 167, 255, 0.24)',
    glassHighlightSoft: 'rgba(245, 243, 250, 0.08)',
    glassInnerSheen: 'rgba(196, 167, 255, 0.07)',
    borderSubtle: 'rgba(196, 167, 255, 0.14)',
    borderViolet: 'rgba(139, 92, 246, 0.38)',
    borderVioletActive: 'rgba(168, 85, 247, 0.72)',
    borderCrystal: 'rgba(196, 167, 255, 0.45)',
    violetGlowSoft: 'rgba(139, 92, 246, 0.16)',
    violetGlowMedium: 'rgba(139, 92, 246, 0.28)',
    violetGlowStrong: 'rgba(168, 85, 247, 0.44)',
    purpleAura: 'rgba(168, 85, 247, 0.14)',
    dangerBg: 'rgba(251, 113, 133, 0.14)',
    dangerBorder: 'rgba(251, 113, 133, 0.38)',
    warningBg: 'rgba(251, 191, 36, 0.14)',
    warningBorder: 'rgba(251, 191, 36, 0.36)',
    successBg: 'rgba(52, 211, 153, 0.14)',
    successBorder: 'rgba(52, 211, 153, 0.36)',
  },
  space: {
    xxs: 4,
    xs: 8,
    sm: 12,
    md: 16,
    lg: 20,
    xl: 24,
    xxl: 32,
    xxxl: 44,
  },
  radius: {
    xs: 8,
    sm: 12,
    md: 16,
    lg: 20,
    xl: 24,
    xxl: 30,
    pill: 9999,
  },
  blur: {
    subtle: 18,
    standard: 28,
    heavy: 42,
    tabBar: 48,
  },
  motion: {
    durationPress: 120,
    durationFast: 180,
    durationStandard: 260,
    durationModal: 320,
    durationAmbientPulse: 4200,
    durationBorderShimmer: 5600,
    springDefault: { duration: 360, dampingRatio: 1 },
    springMomentum: { duration: 380, dampingRatio: 0.82 },
    springSheet: { duration: 300, dampingRatio: 0.85 },
  },
} as const;

export const semantic = {
  bg: {
    canvas: primitive.color.obsidianBlack,
    canvasSecondary: primitive.color.deepObsidian,
    surface: primitive.alpha.glassBase,
    surfaceSolid: primitive.color.glassSurface,
    surfaceElevated: primitive.alpha.glassElevated,
    surfaceElevatedSolid: primitive.color.secondaryGlass,
    overlayScrim: primitive.alpha.glassOverlay,
  },
  text: {
    primary: primitive.color.softWhite,
    secondary: primitive.color.secondaryText,
    muted: primitive.color.mutedText,
    accent: primitive.color.crystalLavender,
    onAccent: primitive.color.softWhite,
    danger: primitive.color.rose,
    warning: primitive.color.amber,
    success: primitive.color.emerald,
  },
  accent: {
    primary: primitive.color.neonViolet,
    secondary: primitive.color.electricPurple,
    highlight: primitive.color.crystalLavender,
    deep: primitive.color.deepViolet,
    glow: primitive.alpha.violetGlowMedium,
  },
  border: {
    subtle: primitive.alpha.borderSubtle,
    luminous: primitive.alpha.borderViolet,
    active: primitive.alpha.borderVioletActive,
    specularTop: primitive.alpha.glassHighlightTop,
  },
  status: {
    synced: primitive.color.emerald,
    syncing: primitive.color.crystalLavender,
    pending: primitive.color.amber,
    offline: primitive.color.secondaryText,
    error: primitive.color.rose,
    conflict: primitive.color.electricPurple,
  },
  priority: {
    low: primitive.color.secondaryText,
    normal: primitive.color.sky,
    high: primitive.color.amber,
    urgent: primitive.color.rose,
  },
  gradients: {
    obsidianCanvas: ['#09090D', '#0E0C17', '#101016'] as const,
    heroGlass: [
      'rgba(139, 92, 246, 0.22)',
      'rgba(32, 27, 43, 0.80)',
      'rgba(16, 16, 22, 0.90)',
    ] as const,
    cardGlass: [
      'rgba(196, 167, 255, 0.09)',
      'rgba(23, 21, 31, 0.78)',
      'rgba(16, 16, 22, 0.86)',
    ] as const,
    luminousBorder: [
      'rgba(196, 167, 255, 0.65)',
      'rgba(139, 92, 246, 0.42)',
      'rgba(168, 85, 247, 0.18)',
      'rgba(139, 92, 246, 0.50)',
    ] as const,
    activeBorder: [
      'rgba(196, 167, 255, 0.95)',
      'rgba(168, 85, 247, 0.82)',
      'rgba(139, 92, 246, 0.55)',
    ] as const,
    primaryButton: ['#9B6BFF', '#8B5CF6', '#7C3AED'] as const,
    specularSheen: [
      'rgba(245, 243, 250, 0.14)',
      'rgba(196, 167, 255, 0.04)',
      'rgba(245, 243, 250, 0)',
    ] as const,
  },
  typography: {
    // Size-specific tracking & inverse leading (Apple UI Typography)
    display: {
      fontSize: 32,
      lineHeight: 37,
      fontWeight: '700' as const,
      letterSpacing: -0.75,
    },
    title1: {
      fontSize: 24,
      lineHeight: 29,
      fontWeight: '700' as const,
      letterSpacing: -0.45,
    },
    title2: {
      fontSize: 19,
      lineHeight: 24,
      fontWeight: '600' as const,
      letterSpacing: -0.3,
    },
    headline: {
      fontSize: 16,
      lineHeight: 21,
      fontWeight: '600' as const,
      letterSpacing: -0.15,
    },
    body: {
      fontSize: 15,
      lineHeight: 22,
      fontWeight: '400' as const,
      letterSpacing: 0,
    },
    callout: {
      fontSize: 14,
      lineHeight: 19,
      fontWeight: '500' as const,
      letterSpacing: 0.05,
    },
    caption: {
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '500' as const,
      letterSpacing: 0.2,
    },
    micro: {
      fontSize: 11,
      lineHeight: 14,
      fontWeight: '600' as const,
      letterSpacing: 0.3,
    },
    metricLarge: {
      fontSize: 36,
      lineHeight: 40,
      fontWeight: '700' as const,
      letterSpacing: -1,
      fontVariant: ['tabular-nums'] as ('tabular-nums')[],
    },
    metricMedium: {
      fontSize: 22,
      lineHeight: 26,
      fontWeight: '700' as const,
      letterSpacing: -0.4,
      fontVariant: ['tabular-nums'] as ('tabular-nums')[],
    },
  },
  shadow: {
    glassCard: {
      shadowColor: '#05040A',
      shadowOffset: { width: 0, height: 14 },
      shadowOpacity: 0.55,
      shadowRadius: 24,
      elevation: 10,
    },
    violetGlow: {
      shadowColor: '#8B5CF6',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.32,
      shadowRadius: 20,
      elevation: 12,
    },
    floatingBar: {
      shadowColor: '#040308',
      shadowOffset: { width: 0, height: 16 },
      shadowOpacity: 0.65,
      shadowRadius: 28,
      elevation: 16,
    },
  },
} as const;

export const componentTokens = {
  card: {
    radius: primitive.radius.xl,
    padding: primitive.space.lg,
    borderWidth: 1,
    blurIntensity: primitive.blur.standard,
  },
  heroCard: {
    radius: primitive.radius.xxl,
    padding: primitive.space.xl,
    borderWidth: 1.25,
    blurIntensity: primitive.blur.heavy,
  },
  button: {
    minHeight: 48,
    minTouchTarget: 44,
    radius: primitive.radius.lg,
    paddingHorizontal: primitive.space.lg,
  },
  chip: {
    minHeight: 36,
    radius: primitive.radius.pill,
    paddingHorizontal: 14,
  },
  tabBar: {
    height: 68,
    radius: 34,
    horizontalInset: 16,
    blurIntensity: primitive.blur.tabBar,
  },
  input: {
    minHeight: 48,
    radius: primitive.radius.md,
    paddingHorizontal: 14,
  },
} as const;

export const theme = {
  primitive,
  semantic,
  component: componentTokens,
} as const;

export type PulsoTheme = typeof theme;
