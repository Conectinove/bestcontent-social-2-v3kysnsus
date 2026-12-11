/* Tailwind config for the frontend react app. This is where the app theme should be defined: https://v2.tailwindcss.com/docs/configuration. */
import type { Config } from 'tailwindcss'
import plugin from 'tailwindcss/plugin'
import animatePlugin from 'tailwindcss-animate'
import typographyPlugin from '@tailwindcss/typography'
import aspectRatioPlugin from '@tailwindcss/aspect-ratio'

export default {
  darkMode: ['class'],
  content: [
    './pages/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './app/**/*.{ts,tsx}',
    './src/**/*.{ts,tsx}',
  ],
  prefix: '',
  theme: {
    container: {
      center: true,
      padding: '2rem',
      screens: {
        xs: '420px',
        sm: '640px',
        md: '768px',
        lg: '1024px',
        xl: '1280px',
        '2xl': '1400px',
      },
    },
    extend: {
      screens: {
        xs: '420px',
      },
      fontFamily: {
        sans: ['Inter var', 'SF Pro Display', 'system-ui', 'sans-serif'],
        display: ['SF Pro Display', 'Inter var', 'system-ui', 'sans-serif'],
        archivo: ['Archivo Black', 'Poppins', 'sans-serif'],
      },
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        sidebar: {
          DEFAULT: 'hsl(var(--sidebar-background))',
          foreground: 'hsl(var(--sidebar-foreground))',
          primary: 'hsl(var(--sidebar-primary))',
          'primary-foreground': 'hsl(var(--sidebar-primary-foreground))',
          accent: 'hsl(var(--sidebar-accent))',
          'accent-foreground': 'hsl(var(--sidebar-accent-foreground))',
          border: 'hsl(var(--sidebar-border))',
          ring: 'hsl(var(--sidebar-ring))',
        },
        chart: {
          1: 'hsl(var(--chart-1))',
          2: 'hsl(var(--chart-2))',
          3: 'hsl(var(--chart-3))',
          4: 'hsl(var(--chart-4))',
          5: 'hsl(var(--chart-5))',
        },
      },
      transitionProperty: {
        width: 'width',
        height: 'height',
      },
      boxShadow: {
        // Aliases Tailwind v4 (valores exatos do tema v4) — o código legado usa shadow-xs/2xs
        xs: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
        '2xs': '0 1px rgba(0, 0, 0, 0.05)',
        subtle: '0 1px 3px 0 rgba(0, 0, 0, 0.05), 0 1px 2px 0 rgba(0, 0, 0, 0.03)',
        elevation: '0 4px 20px rgba(0, 0, 0, 0.05)',
        hi: '0 1px 2px rgba(0,0,0,0.06), 0 6px 16px -4px rgba(0,0,0,0.1), 0 14px 40px -10px rgba(124,58,237,0.14)',
        'hi-hover':
          '0 2px 6px -1px rgba(0,0,0,0.08), 0 10px 28px -6px rgba(0,0,0,0.12), 0 22px 60px -12px rgba(124,58,237,0.24)',
        'hi-float': '0 4px 10px -2px rgba(0,0,0,0.18), 0 10px 28px -6px rgba(124,58,237,0.4)',
      },
      dropShadow: {
        // Aliases Tailwind v4 (valores exatos do tema v4)
        xs: '0 1px 1px rgba(0, 0, 0, 0.05)',
        '2xs': '0 1px 0 rgba(0, 0, 0, 0.05)',
      },
      backdropBlur: {
        // Aliases Tailwind v4 (valores exatos do tema v4)
        xs: '4px',
        '2xs': '2px',
      },
      blur: {
        // Aliases Tailwind v4 (valores exatos do tema v4)
        xs: '4px',
        '2xs': '2px',
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
        // Alias Tailwind v4 (valor exato do tema v4)
        xs: '0.125rem',
      },
      spacing: {
        // Valores numéricos v4 (escala 0.25rem por unidade) usados no código legado
        '0.2': '0.05rem',
        '4.5': '1.125rem',
        '8.5': '2.125rem',
        '15': '3.75rem',
        '18': '4.5rem',
        '22': '5.5rem',
        '23': '5.75rem',
        '26': '6.5rem',
        '84': '21rem',
        '88': '22rem',
      },
      scale: {
        // Alias Tailwind v4
        '102': '1.02',
      },
      ringWidth: {
        // Alias Tailwind v4
        '3': '3px',
      },
      transitionTimingFunction: {
        apple: 'cubic-bezier(0.42, 0, 0.58, 1)',
      },
    },
  },
  plugins: [
    animatePlugin,
    typographyPlugin,
    aspectRatioPlugin,
    // Alias Tailwind v4: outline-hidden (equivalente v3 de outline-none)
    // Variantes registradas como chaves explícitas (addUtilities v3 não aceita lista de variants)
    plugin(({ addUtilities }) => {
      addUtilities({
        '.outline-hidden, .focus\\:outline-hidden:focus, .focus-visible\\:outline-hidden:focus-visible, .hover\\:outline-hidden:hover, .active\\:outline-hidden:active, .disabled\\:outline-hidden:disabled':
          {
            outline: '2px solid transparent',
            'outline-offset': '2px',
          },
      })
    }),
  ],
} satisfies Config
