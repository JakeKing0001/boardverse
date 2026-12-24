import type { Config } from "tailwindcss";

// Le scale `emerald`, `green` e `slate` sono sostituite con il verde e i grigi di
// BoardVerse: ogni classe già presente nei componenti segue la stessa palette
// dei token `--bv-*` in globals.css.
const brandGreen = {
  50: "#eff6f2",
  100: "#dcebe2",
  200: "#b9d8c7",
  300: "#8cc4a7",
  400: "#5cab86",
  500: "#2f8a65",
  600: "#17704f",
  700: "#0b5d44",
  800: "#0a4a37",
  900: "#093c2e",
  950: "#05221a",
};

const neutral = {
  50: "#f6f8f6",
  100: "#eaeeeb",
  200: "#d6ddd8",
  300: "#b9c5be",
  400: "#90a298",
  500: "#5f7168",
  600: "#4a5b53",
  700: "#33433c",
  800: "#22302a",
  900: "#17211d",
  950: "#0f1714",
};

export default {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        'coordinate-light': '#739552',
        'coordinate-dark': '#EBECD0',
        emerald: brandGreen,
        green: brandGreen,
        slate: neutral,
      },
      borderRadius: {
        xl: '0.5rem',
        '2xl': '0.625rem',
        '3xl': '0.75rem',
      },
      boxShadow: {
        sm: '0 1px 1px rgb(20 36 29 / 0.06)',
        lg: '0 1px 2px rgb(20 36 29 / 0.08)',
        xl: '0 1px 2px rgb(20 36 29 / 0.08)',
        '2xl': '0 18px 40px -20px rgb(20 36 29 / 0.35)',
      },
      fontWeight: {
        black: '750',
        bold: '650',
      },
      fontFamily: {
        sans: ['var(--font-geist-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      backgroundImage: {
        'Chessboard-1': "url('/Chessboard-1.jpg')",
      }
    },
  },
  plugins: [],
} satisfies Config;
