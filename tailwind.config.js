/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        display: ['"Cormorant Garamond"', '"Newsreader"', 'Georgia', '"Times New Roman"', 'serif'],
        serif: ['"Newsreader"', '"EB Garamond"', 'Georgia', '"Times New Roman"', 'serif'],
        garamond: ['"EB Garamond"', 'Georgia', 'serif'],
        lora: ['"Lora"', 'Georgia', 'serif'],
        sans: ['"Inter"', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        canvas: 'var(--bg-canvas)',
        surface: 'var(--bg-surface)',
        elevated: 'var(--bg-elevated)',
        subtle: 'var(--bg-subtle)',
        paper: 'var(--bg-paper)',
        ink: {
          DEFAULT: 'var(--text-primary)',
          secondary: 'var(--text-secondary)',
          muted: 'var(--text-muted)',
        },
        line: {
          DEFAULT: 'var(--border-default)',
          strong: 'var(--border-strong)',
        },
        accent: {
          DEFAULT: 'var(--accent)',
          hover: 'var(--accent-hover)',
          soft: 'var(--accent-soft)',
          ink: 'var(--accent-ink)',
        },
        brass: {
          DEFAULT: 'var(--brass)',
          soft: 'var(--brass-soft)',
        },
        sage: {
          DEFAULT: 'var(--sage)',
          soft: 'var(--sage-soft)',
        },
        danger: {
          DEFAULT: 'var(--danger)',
          soft: 'var(--danger-soft)',
        },
      },
      boxShadow: {
        editorial: '0 1px 2px rgba(24, 18, 12, 0.04), 0 8px 28px rgba(24, 18, 12, 0.06)',
        sheet: '0 2px 6px rgba(24, 18, 12, 0.05), 0 22px 60px rgba(24, 18, 12, 0.09)',
        glow: '0 0 0 1px var(--border-default), 0 12px 36px rgba(0,0,0,0.12)',
      },
    },
  },
  plugins: [],
};
